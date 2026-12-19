import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { saveKey } from './qa-mode.js';
import { now } from './clock.js';
// السباق: بوابات ولفّات وعدّاد وقت وأفضل زمن (من 3.1.0: game.js race)
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';   // b376: خط البداية شطرنج   // b349: دمج أجزاء البوابة في ميش واحد
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { STREETS } from './city.js';
import { RACE_CFG } from './race/constants.js';
import { buildTrackFromStreets } from './race/track.js';
import { buildBarriers } from './race/barriers.js';
import { commitReward } from './race/rewards.js';
import { isEn, num } from './i18n.js';

const BEST_KEY = 'cairo-taxi4.race.best.v2';   // b354: v1 كان ساعة حيطة (متضخّم بالوقفات)

export function createRace(scene, taxi, hud, jobs, traffic, opts = {}) {
  /* b666: فيزيا للخصوم — كوليدر kinematic بيتحرك مع الخصم فاللاعب بيخبط فيه فعلًا. */
  const PH = opts.world || null, RAPIER = opts.RAPIER || null;
  const box = document.getElementById('race');
  const big = box && box.querySelector('.rbig');
  const sub = box && box.querySelector('.rsub');
  const actions = box && box.querySelector('.race-actions');
  const retry = actions?.querySelector('[data-race=retry]');
  const leave = actions?.querySelector('[data-race=leave]');
  /* b472: كارت النتيجة كان فيه «العب تاني» و«ارجع للسواقة» بس — مفيش طريق للقائمة الرئيسية */
  const menuBtn = actions?.querySelector('[data-race=menu]');
  retry?.addEventListener('click', () => { if (state !== 'done') return; if (elimMode) start(3, 'elim', true); else if (!paxMode && !driftMode) opts.replay?.(laps); });
  leave?.addEventListener('click', () => { if (state === 'done') stop(); });
  menuBtn?.addEventListener('click', () => { if (state === 'done') { stop(); try { opts.onMenu?.(); } catch (e) {} } });
  function ensureLamps() {
    if (lampEls.length || !box) return;
    const wrap = document.createElement('div');
    wrap.id = 'raceLamps';
    wrap.style.cssText = 'position:fixed;top:64px;left:50%;transform:translateX(-50%);display:flex;gap:14px;z-index:39;pointer-events:none';
    for (let i = 0; i < 3; i++) {
      const d = document.createElement('div');
      d.style.cssText = 'width:28px;height:28px;border-radius:50%;background:#3A3F48;box-shadow:0 2px 8px rgba(0,0,0,.45);transition:background .12s';
      wrap.appendChild(d); lampEls.push(d);
    }
    document.body.appendChild(wrap);
  }
  function lamps(stage) {           // stage: 0..3 = عدد اللي نوّر، 4 = كله أخضر، -1 = مخفي
    ensureLamps();
    const wrap = document.getElementById('raceLamps');
    if (!wrap) return;
    wrap.style.display = stage < 0 ? 'none' : 'flex';
    for (let i = 0; i < lampEls.length; i++) {
      lampEls[i].style.background = stage >= 4 ? '#2ECC71' : (i < stage ? '#E5484D' : '#3A3F48');
    }
  }
  function countdownText() {
    const left = cd - GO_CD;                    // الوقت الباقي قبل GO
    if (left > 0) {
      const n = Math.max(1, Math.ceil(left));
      if (big) { big.textContent = String(n); big.classList.add('rnum'); }
      lamps(4 - Math.min(3, n));
    } else if (cd > 0) {
      if (big) { big.textContent = isEn() ? 'GO!' : 'انطلق!'; big.classList.add('rnum'); }
      lamps(4);
    }
    if (sub && paxMode) {
      sub.textContent = isEn()
        ? `Passenger race · the rider is aboard · drive smooth for a bigger tip`
        : `سباق بالراكب · الراكب معاك · سوّق ناعم عشان الإكرامية تزيد`;
      return;
    }
    if (sub && elimMode) {
      sub.textContent = isEn()
        ? `Elimination · lap ${digits(Math.min(lap, laps))}/${digits(laps)} · last one is out · ${digits(ai.filter((a) => !a.out).length + 1)} left`
        : `إقصاء · لفّة ${digits(Math.min(lap, laps))}/${digits(laps)} · آخر واحد بيطلع · فاضل ${digits(ai.filter((a) => !a.out).length + 1)}`;
      return;
    }
    if (sub && driftMode) {
      sub.textContent = isEn()
        ? `Drift Challenge · ${digits(Math.round(driftScore))} pts · ⏱ ${Math.max(0, driftT).toFixed(1)}s`
        : `تحدي الدريفت · ${digits(Math.round(driftScore))} نقطة · ⏱ ${Math.max(0, driftT).toFixed(1)} ث`;
      return;
    }
    if (sub) sub.textContent = rushMode
      ? (isEn() ? `Checkpoint Rush · ⏱ ${Math.max(0, rushT).toFixed(1)}s · ${gates.length} gates · +${RUSH_ADD}s each`
                : `Checkpoint Rush · ⏱ ${Math.max(0, rushT).toFixed(1)} ث · ${digits(gates.length)} بوابات · +${digits(RUSH_ADD)} ث لكل بوابة`)
      : (isEn()
        ? `Circuit race · ${laps} ${laps === 1 ? 'lap' : 'laps'} · ${gates.length} gates per lap. Pass the gates in order.`
        : `سباق الحلبة · ${laps === 1 ? 'لفّة واحدة' : digits(laps) + ' لفّات'} · ${digits(gates.length)} بوابات في اللفّة. عدّيهم بالترتيب.`);
  }
  let finishTimer=0, gates = [], meshes = [], state = 'idle', lap = 1, laps = 2, idx = 0, t0 = 0, cd = 0, finishedSeconds = 0, best = null, bestLoaded = false, lastGateAt = 0, gateDistRef = Infinity, noProgAt = 0;
  /* b426 (خطة ٨٫١/٨٫٢): العد التنازلي ٤٫٢ ث وGO عند ٣٫٠، بداية صاروخ/بداية بدري،
     وأسباب الفشل (timeout / تخلّف / استنفاد الرجوع). */
  const CNT = RACE_CFG.count;
  const GO_AT = CNT.go;                        // ٣٫٠ ث → لحظة GO
  const TOTAL_CD = CNT.total;                  // ٤٫٢ ث حالة count كاملة
  const GO_CD = TOTAL_CD - GO_AT;              // قيمة cd عند GO (١٫٢)
  let tPress = -1, heldSince = -1, perfectStart = false, bogLeft = 0, lampEls = [], lastTickNum = 0, goShownAt = 0;
  /* b633 (خطة كلود #3): Time Trial + ghost — سباق ضد نفسك. تسجيل ١٠ هرتز للفة،
     وعربية شفافة واحدة بتعيد أفضل لفة على نفس الحلبة. */
  let ttMode = false, rec = [], recAcc = 0, ghostMesh = null, ghostData = null, ghostIdx = 0;
  /* b708 (خطة كلود #١٠): Checkpoint Rush — عدّاد بياخد ١٧ ث عند كل بوابة، ولو خلص الوقت السباق بيخلص.
     من غير خصوم (زي Time Trial) وفوق البوابات الموجودة. */
  let rushMode = false, rushT = 0;
  /* b762 (خطة كلود #٨): Drift Challenge — ٦٠ ثانية، النقط = زاوية الانزلاق × السرعة.
     مفيش خصوم ومفيش جايزة فلوس: تمرين مهارة بيسجّل أحسن نتيجة. */
  let driftMode = false, driftScore = 0, driftT = 0;
  /* b766 (خطة كلود #١١): Elimination — آخر واحد في كل لفّة بيطلع، ٣ لفّات. */
  let elimMode = false, elimOut = [], elimHistory = [], elimFinal = null, elimPlayerOut = false;
  /* b771 (خطة كلود #١٢): سباق بالراكب — الراكب معاك، وتقييمه من نعومة السواقة.
     الإكرامية مكافأة مستقلة (jobs.addMoney) ومش بتلمس معادلة الأجرة. */
  let paxMode = false, paxDamage = 0, paxLastDamage = 0, paxResult = null;
  const currentDamage = () => Math.max(0, Math.min(1, Number(opts.damage?.()) || 0));
  function samplePaxDamage() {
    const nowDamage = currentDamage();
    paxDamage = Math.min(1, paxDamage + Math.max(0, nowDamage - paxLastDamage));
    paxLastDamage = nowDamage;
  }
  const timeLimit = () => CUM.len * Math.max(1, laps) / RACE_CFG.parSpeed * RACE_CFG.hardLimitMul + 12;
  const PAX_TIP_PER_STAR = 12;
  const DRIFT_SEC = 60, DRIFT_K = 0.55, DRIFT_KEY = 'ct4.race.driftbest';
  const readDriftBest = () => { try { const v = Number(localStorage.getItem(DRIFT_KEY)); return Number.isFinite(v) ? v : 0; } catch (e) { return 0; } };
  const writeDriftBest = (v) => { try { localStorage.setItem(DRIFT_KEY, String(Math.round(v))); } catch (e) {} };
  /* b714 (خطة كلود #٧): كأس ٣ سباقات — نقاط 10/6/4/2 ومكافأة آخر الكأس.
     الحفظ مفتاح مستقل (ct4.race.cup) — الحفظ في اللعبة مفاتيح مش بلوب بإصدار،
     فإضافة مفتاح جديد بتقرا القديم صفر من غير أي ترحيل يكسر حساب حد. */
  const CUP_KEY = 'ct4.race.cup', CUP_ROUNDS = 3, CUP_POINTS = [10, 6, 4, 2], CUP_BONUS = 200;
  let cup = null;   // { round, points: [], done }
  function readCup() { try { const o = JSON.parse(localStorage.getItem(CUP_KEY) || 'null'); if (o && typeof o.round === 'number') return o; } catch (e) {} return null; }
  function writeCup(c) { try { localStorage.setItem(CUP_KEY, JSON.stringify(c)); } catch (e) {} }
  function cupState() { if (cup == null) cup = readCup(); return cup ? { round: cup.round, rounds: CUP_ROUNDS, points: cup.points.slice(), total: cup.points.reduce((a, b) => a + b, 0), done: !!cup.done } : null; }
  function startCup() { cup = { round: 0, points: [], done: false }; writeCup(cup); return start(1, null, true); }
  function cupAfterRace(place) {
    if (!cup || cup.done) return null;
    const p = Math.max(0, Math.min(3, (place || 4) - 1));
    cup.points.push(CUP_POINTS[p]);
    cup.round++;
    let bonus = 0;
    if (cup.round >= CUP_ROUNDS) { cup.done = true; bonus = CUP_BONUS; if (bonus > 0) commitReward(jobs.addMoney, bonus); }
    writeCup(cup);
    return { place, points: CUP_POINTS[p], round: cup.round, rounds: CUP_ROUNDS, total: cup.points.reduce((a, b) => a + b, 0), bonus, done: cup.done };
  }
  /* b722 (قياس): البوابة الأولى على ١٨٩م والبوابات كل ~٢٤٧م — ١٧ ث معناها متوسط ٤٤ كم/س
     على الأقل من غير أي غلطة. قياس السواقة المستقيمة: ١٥م في ٦.٣ ث من الثبات.
     العدّاد بقى ٢٥ ث لكل بوابة (والسقف ٩٠). */
  const RUSH_ADD = 25, RUSH_CAP = 90;
  const GHOST_KEY = () => BEST_KEY + '.ghost.' + ACTIVE_TRACK.id;

  /* b422 (خطة كلود ٦٫٦/٩٫٤): أفضل زمن **لكل حلبة** مش مفتاح واحد لكل الحلبات. */
  function trackKey() { return BEST_KEY + '.' + ACTIVE_TRACK.id; }
  /* مفتاح النسخة القديمة (هندسي) — بيتقرا مرة واحدة للترحيل بس. */
  function legacyTrackKey() {
    const p0 = CIRCUIT && CIRCUIT.pts && CIRCUIT.pts[0];
    return BEST_KEY + '.' + (CUM.len ? Math.round(CUM.len) : 0) + '.' + (p0 ? Math.round(p0.x) + 'x' + Math.round(p0.z) : '0');
  }
  function readBest() {
    try {
      const saved = localStorage.getItem(saveKey(trackKey()));
      if (saved !== null) { const n = Number(saved); return Number.isFinite(n) && n >= 0 ? n : null; }
      /* b627: ترحيل — أفضل زمن محفوظ بالمفتاح الهندسي القديم بيتنقل لمعرّف الحلبة
         الحالية مرة واحدة، فمحدش يفقد رقمه. */
      const old = localStorage.getItem(saveKey(legacyTrackKey()));
      if (old !== null) {
        const n = Number(old);
        if (Number.isFinite(n) && n >= 0) { try { localStorage.setItem(saveKey(trackKey()), String(n)); } catch (e) {} return n; }
      }
      return null;
    } catch (e) { return null; }
  }
  function writeBest(v) { try { localStorage.setItem(saveKey(trackKey()), String(v)); } catch (e) {} }
  function ensureBest() { if (!bestLoaded) { best = readBest(); bestLoaded = true; } return best; }
  /* b387: حد السباقات اليومي — أول ٣ سباقات بجايزة كاملة، وبعدهم ٣٠٪. السباق كان بيكسب
     ~٤٠× المشوار، فده كان بيقتل حلقة الزبون → الأجرة → التطوير. */
  const DAY_KEY = 'race.day';
  /* b388: الساعة بتاعة الجهاز مش مرجع موثوق — اللاعب يغيّر تاريخ الموبايل وياخد ٣ سباقات
     كاملة كل مرة. القاعدة: بنصفّر العدّاد لما اليوم يتغيّر للأمام بس. لو الساعة رجعت لورا
     (ts أحدث من دلوقتي بأكتر من دقيقة) بنحافظ على العدّاد زي ما هو. */
  /* b388: العدّاد اليومي بقى **نافذة متحركة ٦ ساعات** بدل «تاريخ اليوم». تاريخ اليوم كان
     بيتصفّر بتغيير ساعة الجهاز؛ والنافذة كمان بتحسب أي طابع زمني في المستقبل (ساعة رجعت
     لورا) على إنه «حصل حالًا»، فالرجوع لورا مابيفتحش السباق. */
  const WINDOW_MS = RACE_CFG.rewards.cap.windowMs, FULL_RACES = RACE_CFG.rewards.cap.starts, KEEP_STAMPS = 12;
  /* b852 (المالك): «محاولة إضافية» — بعد ما الـ٥ يخلصوا اللاعب يقدر ياخد لحد ٣ محاولات
     زيادة في نفس اليوم، من غير ما يمسح أي حاجة. الحد اليومي بيفضل موجود كفكرة رجوع يومي. */
  const EXTRA_KEY = 'race.extra', EXTRA_MAX = 3;
  function extrasToday() {
    try {
      const raw = localStorage.getItem(saveKey(EXTRA_KEY));
      if (!raw) return 0;
      const o = JSON.parse(raw);
      const today = new Date().toDateString();
      return (o && o.day === today && Number.isFinite(o.n)) ? o.n : 0;
    } catch (e) { return 0; }
  }
  function addExtra() {
    const n = extrasToday();
    if (n >= EXTRA_MAX) return { ok: false, n, max: EXTRA_MAX };
    try { localStorage.setItem(saveKey(EXTRA_KEY), JSON.stringify({ day: new Date().toDateString(), n: n + 1 })); } catch (e) {}
    syncAttempts();
    return { ok: true, n: n + 1, max: EXTRA_MAX };
  }
  const raceCap = () => FULL_RACES + extrasToday();
  /* b421 (خطة كلود ٩٫٥): تعزية الفشل — عدد البوابات × ٣ بحد أقصى ٢١، في أول محاولتين
     فشل خلال نافذة ٦ ساعات، وبدون ميداليات. */
  const FAIL_KEY = 'race.fails';
  function readDay() { try { const o = JSON.parse(localStorage.getItem(saveKey(DAY_KEY)) || '{}'); return Array.isArray(o.ts) ? o.ts : []; } catch (e) { return []; } }
  function racesToday() {
    const now = Date.now();
    return readDay().filter((t) => typeof t === 'number' && (now - t) < WINDOW_MS).length;
  }
  function readFails() { try { const o = JSON.parse(localStorage.getItem(saveKey(FAIL_KEY)) || '{}'); return Array.isArray(o.ts) ? o.ts : []; } catch (e) { return []; } }
  /* b421: طوابع النوافذ بـDate.now مش بساعة اللعبة — ساعة اللعبة بتبدأ من صفر مع كل
     تحميل صفحة، فالنافذة كانت بتتصفّر مع كل refresh. */
  function failsInWindow() { const n = Date.now(); return readFails().filter((t) => typeof t === 'number' && (n - t) < WINDOW_MS).length; }
  function bumpFails() {
    const n = Date.now();
    const keep = readFails().filter((t) => typeof t === 'number' && (n - t) < WINDOW_MS * 4).concat([n]).slice(-KEEP_STAMPS);
    try { localStorage.setItem(saveKey(FAIL_KEY), JSON.stringify({ ts: keep })); } catch (e) {}
  }
  function consolationPrize(gates) {
    const c = RACE_CFG.rewards;
    if (failsInWindow() >= c.consolationPaidPerWindow) return 0;
    return Math.min(c.consolationMax, Math.max(0, gates) * c.consolationPerGate);
  }

  /* b699 (خطة كلود #6): كام ثانية فاضلة لحد ما تفتح محاولة جديدة — أقدم طابع في النافذة + ٦ ساعات. */
  function nextRaceInMs() {
    const now = Date.now();
    const ts = readDay().filter((t) => typeof t === 'number' && (now - t) < WINDOW_MS).sort((a, b) => a - b);
    if (ts.length < FULL_RACES) return 0;
    const openAt = ts[ts.length - FULL_RACES] + WINDOW_MS;
    return Math.max(0, openAt - now);
  }
  function nextRaceLabel() {
    const ms = nextRaceInMs();
    const m = Math.ceil(ms / 60000);
    return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
  }

  function bumpRaces() {
    const now = Date.now();
    const keep = readDay().filter((t) => typeof t === 'number' && (now - t) < WINDOW_MS * 4).concat([now]).slice(-KEEP_STAMPS);
    try { localStorage.setItem(saveKey(DAY_KEY), JSON.stringify({ ts: keep })); } catch (e) {}
  }

  /* b345: حلبة مقفولة — مسار واحد ثابت حوالين بلوك ٢×٢ في شبكة الشوارع،
     بدل ٤ بوابات عشوائية على شوارع مفتوحة. نقطة البداية/النهاية بتتحط عند أقرب
     نقطة على المسار للعربية، فاللاعب مش محتاج يتنقل قبل ما يبدأ. */
  /* b421 (خطة كلود ٣٫١): الحلبة بقت من مولّد المسارات — حلقة عضوية على شبكة الشوارع
     الحقيقية بدل مستطيل بلوكين. عرض الطريق لكل نقطة بياخده من الشارع اللي النقطة عليه،
     فالبوابات بتتقاس على عرض الأسفلت الصح. المستطيل القديم فضل كخطة بديلة لو المولّد فشل. */
  function rectCircuit() {
    const ns = STREETS.filter((s) => s.axis === 'z').sort((a, b) => a.c - b.c);
    const ew = STREETS.filter((s) => s.axis === 'x').sort((a, b) => a.c - b.c);
    if (ns.length < 6 || ew.length < 6) return null;
    const i0 = 2, i1 = 4, j0 = 2, j1 = 4;            // بلوكين × بلوكين (١٨٠م × ١٨٠م)، بعيد عن ميدان التحرير
    const x0 = ns[i0].c, x1 = ns[i1].c, z0 = ew[j0].c, z1 = ew[j1].c;
    const wNS = ns[i0].w, wEW = ew[j0].w;
    const corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
    const pts = [];
    const STEP = 4;
    for (let k = 0; k < 4; k++) {
      const a = corners[k], b = corners[(k + 1) % 4];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len = Math.hypot(dx, dz), n = Math.max(1, Math.round(len / STEP));
      for (let t = 0; t < n; t++) {
        const f = t / n;
        pts.push({ x: a[0] + dx * f, z: a[1] + dz * f, dx: dx / len, dz: dz / len, roadW: (k % 2 === 0 ? wEW : wNS) });
      }
    }
    return { pts, x0, x1, z0, z1, wNS, wEW };
  }

  /* b627 (خطة كلود #2): ٦ حلبات بمعرّفات **ثابتة** — الاختيار بيتحفظ في localStorage
     والحلبة بتتبني بنفس الـseed كل مرة، فمفتاح أفضل الزمن بيلزق بالمعرّف مش بالهندسة.
     الحلبات هنا بيانات بس؛ شاشة الاختيار في اللوبي بند لوحده. */
  const TRACKS = [
    { id: 'tahrir',  seed: 6,  ar: 'التحرير',      en: 'Tahrir' },
    { id: 'corniche', seed: 11, ar: 'الكورنيش',    en: 'Corniche' },
    { id: 'downtown', seed: 17, ar: 'وسط البلد',   en: 'Downtown' },
    { id: 'zamalek',  seed: 23, ar: 'الزمالك',     en: 'Zamalek' },
    { id: 'abbasiya', seed: 31, ar: 'العباسية',    en: 'Abbasiya' },
    { id: 'maadi',    seed: 41, ar: 'المعادي',     en: 'Maadi' }
  ];
  const TRACK_STORE = 'race.track';
  function savedTrackId() {
    try { const v = localStorage.getItem(TRACK_STORE); if (v && TRACKS.some((t) => t.id === v)) return v; } catch (e) {}
    return TRACKS[0].id;
  }
  const ACTIVE_TRACK = TRACKS.find((t) => t.id === savedTrackId()) || TRACKS[0];
  const TRACK_SEED = ACTIVE_TRACK.seed || RACE_CFG.track.seeds || 6;
  function roadWidthAt(x, z) {
    let best = RACE_CFG.track.defaultWidth, bd = Infinity;
    for (const st of STREETS) {
      const off = Math.abs((st.axis === 'z' ? x : z) - st.c);
      if (off < bd) { bd = off; best = st.w || RACE_CFG.track.defaultWidth; }
    }
    return best;
  }
  let trackMinClear = null, trackMinKerb = null, gateMoves = [], rivalsAllDone = false;   // b896: أقل مسافة من وش كوليدر على المسار (بعد التصحيح)
  const CIRCUIT = (() => {
    let t = null;
    try { t = buildTrackFromStreets(STREETS, TRACK_SEED); } catch (e) { t = null; }
    if (!t || !t.ok || !t.pts || t.pts.length < 12) return rectCircuit();
    const pts = t.pts, n = pts.length;
    const out = pts.map((q, i) => {
      const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
      const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
      return { x: q.x, z: q.z, dx: dx / L, dz: dz / L, roadW: roadWidthAt(q.x, q.z) };
    });
    /* b897 (الإدارة): **البوابات مثبّتة** — التصحيح بيمشي على الأجزاء اللي بينها بس.
       البوابة اللي أقرب من ٣ م من وش بلوك بتتزحزح هي نفسها (أقل قدر)، وباقي النقاط
       بتتزحزح عمودي لحد ٣ م من البلوك و٢ م من الكيرب. */
    try {
      const od = opts && opts.obstacleDist;
      const kd = opts && opts.kerbDist;
      if (od) {
        const n2 = out.length;
        const cum = [0];
        for (let i = 1; i <= n2; i++) { const a = out[i - 1], b = out[i % n2]; cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.z - a.z)); }
        const total = cum[n2] || 1;
        let sIdx = 0, bdS = Infinity;
        for (let i = 0; i < n2; i++) { const d = (out[i].x + 98) ** 2 + (out[i].z + 90) ** 2; if (d < bdS) { bdS = d; sIdx = i; } }
        const FR = [0.12, 0.25, 0.38, 0.5, 0.62, 0.75, 0.88, 1.0];
        const locked = new Set();
        gateMoves = [];
        for (const f of FR) {
          const want = cum[sIdx] + f * total;
          let bi = 0, bd = Infinity;
          for (let i = 0; i < n2; i++) { const d = Math.abs(cum[i] - want); if (d < bd) { bd = d; bi = i; } }
          const q = out[bi];
          const d0 = od(q.x, q.z);
          if (d0 < 3) {
            const px = q.dz, pz = -q.dx;
            let best = null, bs = d0;
            for (const sgn of [1, -1]) for (const step of [1, 2, 3, 4, 5, 6]) {
              const cx = q.x + px * sgn * step, cz = q.z + pz * sgn * step;
              const dd = od(cx, cz);
              if (dd > bs) { bs = dd; best = { x: cx, z: cz }; }
            }
            if (best) {
              gateMoves.push({ gate: FR.indexOf(f) + 1, from: [+q.x.toFixed(1), +q.z.toFixed(1)], to: [+best.x.toFixed(1), +best.z.toFixed(1)], before: +d0.toFixed(2), after: +bs.toFixed(2) });
              q.x = best.x; q.z = best.z;
            }
          }
          locked.add(bi);
          for (const o of [-2, -1, 1, 2]) locked.add((bi + o + n2) % n2);
        }
        const score = (x, z) => Math.min(od(x, z) - 3, kd ? kd(x, z) - 2 : 99);
        const push = (i, steps) => {
          const q = out[i];
          if (score(q.x, q.z) >= 0) return;
          const px = q.dz, pz = -q.dx;
          let best = null, bs = score(q.x, q.z);
          for (const sgn of [1, -1]) for (const step of steps) {
            const cx = q.x + px * sgn * step, cz = q.z + pz * sgn * step;
            const dd = score(cx, cz);
            if (dd > bs) { bs = dd; best = { x: cx, z: cz }; }
          }
          if (best) { q.x = best.x; q.z = best.z; }
        };
        const dirs = () => { for (let i = 0; i < n2; i++) { const a = out[(i + n2 - 1) % n2], b = out[(i + 1) % n2]; const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1; out[i].dx = dx / L; out[i].dz = dz / L; } };
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 0; i < n2; i++) if (!locked.has(i)) push(i, [3.6, 5, 7]);
          for (let i = 0; i < n2; i++) {
            if (locked.has(i)) continue;
            const a = out[(i + n2 - 1) % n2], b = out[(i + 1) % n2];
            out[i].x = (a.x + 2 * out[i].x + b.x) / 4;
            out[i].z = (a.z + 2 * out[i].z + b.z) / 4;
          }
          dirs();
        }
        for (let rep = 0; rep < 3; rep++) for (let i = 0; i < n2; i++) if (!locked.has(i)) push(i, [3.2, 4.5, 6, 8, 10]);
        dirs();
        let mb = Infinity, mk = Infinity, worst = null;
        for (const q of out) { const d = od(q.x, q.z); if (d < mb) { mb = d; worst = [+q.x.toFixed(1), +q.z.toFixed(1)]; } const dk = kd ? kd(q.x, q.z) : 99; if (dk < mk) mk = dk; }
        trackMinClear = +mb.toFixed(2); trackMinKerb = +mk.toFixed(2);
        try { console.warn('[TRACK] minBlock ' + trackMinClear + ' worst ' + JSON.stringify(worst) + ' · minKerb ' + trackMinKerb + ' · gateMoves ' + JSON.stringify(gateMoves)); } catch (e) {}
      }
    } catch (e) {}
    return { pts: out, seed: t.seed, genLen: t.length };
  })();

  /* b347: جدول المسافة التراكمية على الحلبة — كل الترتيب مبني على المسافة الحقيقية
     على المسار، مش على السرعة ولا على المسافة المستقيمة للعربية. */
  const CUM = (() => {
    if (!CIRCUIT) return { cum: [], len: 0 };
    const cum = [0];
    for (let i = 1; i <= CIRCUIT.pts.length; i++) {
      const a = CIRCUIT.pts[i - 1], b = CIRCUIT.pts[i % CIRCUIT.pts.length];
      cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
    }
    return { cum, len: cum[cum.length - 1] };
  })();

  function nearestOnCircuit(p) {
    if (!CIRCUIT) return 0;
    let best = 0, bd = Infinity;
    for (let i = 0; i < CIRCUIT.pts.length; i++) {
      const q = CIRCUIT.pts[i];
      const d = (q.x - p.x) * (q.x - p.x) + (q.z - p.z) * (q.z - p.z);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  let rivalHits = 0, lastRivalHit = -9, paceRef = 0, paceDone = false, paceMark = null;
  let startIdx = 0, finishMesh = null, finishMat = null, barriers = null;
  let gatesCrossed = 0;
  let ai = [], posEl = null, arrowEl = null, arrowGlyph = null, arrowLabel = null, timeEl = null, arrowDeg = 0, myTotal = 0, myLap = 1, lastP = 0, /* b668 (المينا): السرعات نزلت من 15/16.2/17.4 م/س (54/58/63 كم/س) لـ13.9/15/16.1 (50/54/58).
       السبب بالرقم: متابع المسار المدمج (سواقة آلية مثالية) بيعمل متوسط ٦٢ كم/س، وكان أسرع خصم
       ٦٢.٦ كم/س — يعني أسرع خصم = سواقة آلية مثالية، والسباق مستحيل على لاعب موبايل بإيده.
       أسرع خصم بقى أقل من الآلي المثالي بحوالي ٧٪. */
  aiSpeeds = [13.9, 15.0, 16.1];
  /* b791 (الإدارة): سقف ثابت لسرعة الخصم — اللاعب السريع لازم يقدر يسبق فعلاً،
     والمعايرة بتخلّي المتصدّر أبطأ من سرعة اللاعب النضيفة بـ٢٪ (٢–٣ ث في اللفة). */
  const RIVAL_MAX = 16.4;
  let finishOrder = [], elapsed = 0, lastTick = 0;
  let lastAlong = null;   // b351: المسافة الطولية للبوابة الحالية في الفريم اللي فات
  /* b435 (خطة ٨٫٢): المركز بيتحسب كل ٠٫١ ث، وظهوره ما بيتغيّرش غير لو ثبت ٠٫٢٥ ث. */
  let posTick = 0, posShown = 0, posCand = 0, posCandFor = 0;
  /* b435 (خطة ٨٫٧): لقطة موضع العربية قبل ما السباق ينقلها لخط البداية — بترجع عند الخروج. */
  let preSnap = null;
  let missedAt = 0;       // b366: وقت ما اللاعب عدّى مستوى بوابة برّه الإطار
  /* b441: الأسماء كانت عربي متجمّد، فكانت بتطلع في كارت النتيجة الإنجليزي
     («. أنت ·»، «. الخصم ١»). بقت حسب اللغة. */
  /* b625 (المالك): أسماء الخصوم كانت فيها أرقام («المنافس 1») فتظهر «2. المنافس 3».
     بقت أسماء من غير أي رقم. */
  const NAMES_AR = { me: 'أنت', ai0: 'سامح', ai1: 'هدى', ai2: 'كريم' };
  const NAMES_EN = { me: 'You', ai0: 'Rival 1', ai1: 'Rival 2', ai2: 'Rival 3' };
  const nmOf = (id) => (isEn() ? NAMES_EN : NAMES_AR)[id] || id;
  const finishTimes = {};
  function recordFinish(id, t) { if (finishOrder.indexOf(id) < 0) { finishOrder.push(id); finishTimes[id] = (typeof t === 'number' ? t : elapsed); } }
  function orderText() {
    return finishOrder.map((id, i) => (i + 1) + '. ' + nmOf(id)).join('  ·  ');
  }

  function circuitPointAt(dist, hint) {
    if (!CIRCUIT || !CUM.len) return { x: 0, z: 0, dx: 0, dz: 1 };
    const n = CIRCUIT.pts.length;
    const d = ((dist % CUM.len) + CUM.len) % CUM.len;
    /* b370: hint = آخر قطعة وصلها الخصم — بنبدأ منها بدل ما نلف على ١٨٠ نقطة كل فريم. */
    let i = (hint > 0 && hint < n && CUM.cum[hint] <= d) ? hint : 0;
    while (i < n && CUM.cum[i + 1] < d) i++;
    const a = CIRCUIT.pts[i % n], b = CIRCUIT.pts[(i + 1) % n];
    const seg = Math.max(1e-6, CUM.cum[i + 1] - CUM.cum[i]);
    const f = (d - CUM.cum[i]) / seg;
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, dx: a.dx, dz: a.dz, roadW: a.roadW, i };
  }

  /* مسافة العربية الحقيقية على المسار من خط البداية (مع اللفّات) */
  function playerTotal() {
    if (!CIRCUIT || !CUM.len || !gates.length) return 0;
    const gate = gates[idx];
    const from = idx > 0 ? gates[idx - 1].lapDistance : 0;
    const to = gate.lapDistance;
    const p = taxi.root.position;
    const remaining = (gate.x - p.x) * gate.dx + (gate.z - p.z) * gate.dz;
    // Estimate distance traveled within the current gate segment, not distance remaining.
    const progress = Math.max(from, Math.min(to, to - remaining));
    return (myLap - 1) * CUM.len + progress;
  }

  function buildAI(n) {
    for (const a of ai) { if (a.rb && PH) { try { PH.removeRigidBody(a.rb); } catch (e) {} a.rb = null; } if (a.mat) a.mat.dispose(); if (a.mat2) a.mat2.dispose(); if (a.mesh) a.mesh.dispose(); if (a.cabin) a.cabin.dispose(); }
    ai = [];
    /* b348: الخصوم عربيات حقيقية من ميش المرور نفسه (instance = درو كول واحد زي أي عربية مرور)،
       مش مكعبات. تلات موديلات × تلات ألوان. */
    /* الموديلات اللي عندها ميش بودي ملوّن (paint) بس — 'taxi' مثلاً بوديه ميش trim مفيش له لون instance */
    const want = ['fiat', 'lada', 'hatch', 'micro'];   // عربيات ملاكي بس — التراك مش خصم سباق
    const avail = [];
    for (const id of want) {
      const mm = traffic && traffic.modelMesh ? traffic.modelMesh(id) : null;
      if (mm && mm.paint) avail.push(mm);
    }
    const cols = ['#c0392b', '#2f6fd0', '#e0b13a'];
    for (let i = 0; i < n && avail.length; i++) {
      const mm = avail[i % avail.length];
      if (!mm || !mm.paint) continue;                       // مفيش مرور؟ مش بنحط مكعبات مكانه
      const root = mm.paint.createInstance('raceAI' + i);
      root.isPickable = false; root.rotationQuaternion = null;
      if (root.instancedBuffers) root.instancedBuffers.color = Color3.FromHexString(cols[i % cols.length]);
      let trim = null;
      if (mm.trim) {
        trim = mm.trim.createInstance('raceAI' + i + '_t');
        trim.isPickable = false; trim.rotationQuaternion = null;
      }
      meshes.push(root); if (trim) meshes.push(trim);
      /* b366: الخصوم كانوا بيبدأوا ١٨/٣٠/٤٢ م **ورا** خط البداية، فاللاعب مايشوفهمش أبدًا
         (كاميرا مطاردة بدون مرايا). بقوا على الشبكة **قدّامه** — ١٢/٢٤/٣٦ م — ومسافة
         الفوز بتاعتهم بتزيد بنفس المقدار عشان أوقاتهم تفضل زي ما هي بالظبط. */
      const headStart = 12 + i * 12;
      const rec = { body: root, cabin: trim, total: headStart, headStart, speed: aiSpeeds[i % aiSpeeds.length], baseSpeed: aiSpeeds[i % aiSpeeds.length], speedTarget: aiSpeeds[i % aiSpeeds.length], finished: false, lane: (i - 1) * 2.2 };
      if (PH && RAPIER) {
        try {
          const rb = PH.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0.75, 0));
          const _ac = PH.createCollider(RAPIER.ColliderDesc.cuboid(0.88, 0.62, 2.06).setFriction(0.7).setRestitution(0.12), rb);
          /* b789: الكولايدر باسمه عشان التلامس مع اللاعب يبان في __ct4.contacts() بالاسم */
          try { opts.colliderNames && opts.colliderNames.set(_ac.handle, 'race rival ' + i); } catch (e) {}
          rec.rb = rb;
        } catch (e) { rec.rb = null; }
      }
      ai.push(rec);
      placeAI(rec);
    }
  }

  function placeAI(a) {
    if (!a || !a.body) return;
    /* b370: circuitPointAt بتلف على ~١٨٠ نقطة كل فريم لكل خصم. بنبدأ البحث من آخر قطعة
       وصلها الخصم — التقدّم بطيء فمفيش داعي نبدأ من الصفر كل مرة. */
    const q = circuitPointAt(CUM.cum[startIdx] + a.total, a.seg);
    a.seg = q.i;
    const yaw = Math.atan2(q.dx, q.dz);
    /* b637 (خطة كلود #4): كل خصم بيمشي على خطه (±٢.٢ م من منتصف المسار) — مش كلهم
       على نفس الخط بالظبط. الإزاحة عمودية على اتجاه المسار. */
    const ln = a.lane || 0;
    const px = q.x + q.dz * ln, pz = q.z - q.dx * ln;
    a.body.position.x = px; a.body.position.z = pz;
    a.body.rotation.y = yaw;
    if (a.rb) {
      try {
        a.rb.setNextKinematicTranslation({ x: px, y: 0.75, z: pz });
        a.rb.setNextKinematicRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
      } catch (e) {}
    }
    if (a.cabin) {                 // b348: الـtrim instance منفصل — لازم يتحرك مع البودي
      a.cabin.position.x = px; a.cabin.position.z = pz; a.cabin.rotation.y = yaw;
    }
  }
  function aiStep(dt) {
    const goal = laps * CUM.len;
    for (let i = 0; i < ai.length; i++) {
      const a = ai[i];
      if (a.finished || a.out) continue;   // b766: المُقصى مابيكملش
      /* b637: شخصية لكل خصم — خط جانبي، معامل خطأ ثابت، وغَلطة كل ~٢٠ بوابة (١.٦ ث
         سرعة ٨٥٪)، وrubber-band ±٨٪ حسب الفرق مع اللاعب. */
      if (a.lane == null) a.lane = 0;
      if (!a.err) { a.err = 0.97 + (i * 0.02); a.errUntil = 0; a.nextErrAt = 18 + i * 7; }
      let mul = a.err;
      if (a.total > a.nextErrAt) { a.nextErrAt += 20 + i * 5; a.errUntil = elapsed + 1.6; }
      if (a.errUntil && elapsed < a.errUntil) mul *= 0.85;
      /* b789: تلامس حقيقي مع اللاعب — الخصم بيبطّأ لحظة، وبُعده عن خط اللاعب بيزيد،
         ومفيش نيّة إنه يعدّي من جوه العربية. الفيزياء (kinematic ضد dynamic) هي اللي
         بتمنع الاختراق؛ ده رد الفعل اللي بعدها. */
      if (a.slowUntil && elapsed < a.slowUntil) mul *= (a.slowMul || 0.85);
      if (taxi && taxi.root) {
        const dxp2 = taxi.root.position.x - a.body.position.x, dzp2 = taxi.root.position.z - a.body.position.z;
        const d2p = dxp2 * dxp2 + dzp2 * dzp2;
        if (d2p < 26) {
          const yawA2 = a.body.rotation ? a.body.rotation.y : 0;
          const hxA = Math.sin(yawA2), hzA = Math.cos(yawA2);
          const fwdP = dxp2 * hxA + dzp2 * hzA, latP = -dxp2 * hzA + dzp2 * hxA;
          if (Math.abs(fwdP) < 4.4 && Math.abs(latP) < 2.0) {
            /* b887 (الإدارة/مينا): الخصم كان بيكمّل من خلال اللاعب (kinematic) — كل خبطة
               بتتحسب على اللاعب لوحده. بقى بيفرمل بجد لما يبقى جوّه جسمه (٣٪ من سرعته
               لـ٠٫٦ ث) بدل ما يعدّي، وبيرجع بعدها. */
            const closeIn = d2p < 7.3;   // ≈ ٢٫٧ م
            a.slowUntil = elapsed + (closeIn ? 0.6 : 1.2);
            a.slowMul = closeIn ? 0.03 : 0.84;
            a.laneBase = Math.max(-3, Math.min(3, (a.laneBase || 0) + (latP >= 0 ? -0.9 : 0.9)));
            if (elapsed - lastRivalHit > 0.7) {
              lastRivalHit = elapsed; rivalHits++;
              /* دفعة للاعب: فقدان ~١٢٪ من السرعة مرة واحدة لكل تلامس — الإحساس بالخبطة */
              try {
                const lv = taxi.body.linvel(); const k = 0.88;
                taxi.body.setLinvel({ x: lv.x * k, y: lv.y, z: lv.z * k }, true);
              } catch (e) {}
            }
          }
        }
      }
      /* b791 (الإدارة): مفيش تعديل سرعة في نفس الفريم. الخصم بيمشي ناحية سرعته
         المستهدفة بمعدل ١٫٢ م/ث في الثانية — يعني فرق ٣ م/ث بيتاخد ~٢٫٥ ث.
         والسقف RIVAL_MAX ثابت، فلاعب سريع بيسبق بجد. */
      const gap = (myTotal || 0) - a.total;
      const band = gap > 60 ? 1.06 : (gap < -60 ? 0.94 : 1);
      const tgt = Math.min(RIVAL_MAX, (a.speedTarget || a.baseSpeed || a.speed) * band);
      const step = 1.2 * dt;
      if (a.speed < tgt) a.speed = Math.min(tgt, a.speed + step);
      else if (a.speed > tgt) a.speed = Math.max(tgt, a.speed - step);
      /* b699 (خطة كلود #4): دفاع — لو اللاعب قريب ورا (٠ لـ١٢م) الخصم بيقفل الخط ناحيته. */
      if (a.laneBase == null) a.laneBase = a.lane || 0;
      let laneWant = a.laneBase;
      if (gap < 0 && gap > -12 && a.body && taxi && taxi.root) {
        const dxp = taxi.root.position.x - a.body.position.x;
        const dzp = taxi.root.position.z - a.body.position.z;
        const yawA = a.body.rotation ? a.body.rotation.y : 0;
        const side = Math.sign(dxp * Math.cos(yawA) - dzp * Math.sin(yawA)) || 1;
        laneWant = Math.max(-3, Math.min(3, side * 1.6));
        a.defending = true;
      } else { a.defending = false; }
      a.lane = a.lane + (laneWant - a.lane) * Math.min(1, dt * 3);
      a.total += a.speed * mul * dt;
      placeAI(a);
      if (!a.finished && goal > 0 && a.total >= goal + (a.headStart || 0)) { a.finished = true; recordFinish('ai' + i, elapsed); if (!firstRivalAt) firstRivalAt = elapsed; }
    }
  }

  /* الترتيب: تنازلي بالمسافة الحقيقية على المسار. السرعة مش داخلة في الحساب. */
  function standings() {
    const rows = elimMode && elimPlayerOut ? [] : [{ id: 'me', total: myTotal, you: true }];
    for (let i = 0; i < ai.length; i++) { if (ai[i].out) continue; rows.push({ id: 'ai' + i, total: elimMode ? Math.max(0, ai[i].total - ai[i].headStart) : ai[i].total, speed: ai[i].speed }); }
    rows.sort((a, b) => b.total - a.total);
    return rows;
  }

  /* b367: أرقام عربية في واجهة عربية — الأرقام اللاتينية وسط نص عربي بتكسر الترتيب البصري. */
  /* b464: أرقام لاتينية في كل حاجة (قرار main بعد تدقيق الترجمة) */
  /* b528 (الإدارة/صوفيا): كل رقم في الواجهة العربية عربي — كان بيرجّع لاتيني
     فطلّع «2 لفّات · 8 بوابات» وسط شاشة عربية. num() في i18n بتحوّل حسب اللغة. */
  const digits = (s) => String(s);   // b530: لاتيني
  /* b423: عزل ثنائي الاتجاه — أي رقم أو وقت بيتلف بـspan اتجاهه LTR عشان مايتقلبش
     في السياق العربي («٩٠.٠» كانت بتظهر «٠.٠٩»). */
  const iso = (s) => '<span class="nb">' + s + '</span>';
  function fmtTime(sec) {
    const tenths = Math.max(0, Math.round(sec * 10));
    const m = Math.floor(tenths / 600), s2 = (tenths - m * 600) / 10;
    return m + ':' + (s2 < 10 ? '0' : '') + s2.toFixed(1);   // b370: قاعدة i18n — الـHUD لاتيني دايمًا
  }
  // Project onto only the leg leading to the active gate. A straight bearing can point across buildings.
  function guideToGate(p = taxi.root.position) {
    const g = gates[idx];
    if (!g || !CIRCUIT || !CUM.len) return null;
    const start = CUM.cum[startIdx];
    const from = start + (idx ? gates[idx - 1].lapDistance : 0), to = start + g.lapDistance;
    let best = Infinity, at = from, closest = null;
    const near = Math.hypot(g.x - p.x, g.z - p.z);
    for (let d = from; d < to; d += 5) {
      const end = Math.min(to, d + 5), a = circuitPointAt(d), b = circuitPointAt(end);
      const dx = b.x - a.x, dz = b.z - a.z;
      const f = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      const x = a.x + f * dx, z = a.z + f * dz, dist = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (dist < best) { best = dist; at = d + f * (end - d); closest = { x, z }; }
    }
    const offRoute = best > 12 ** 2;
    const past = (p.x - g.x) * g.dx + (p.z - g.z) * g.dz >= 0;
    /* b889 (مينا): الهدف كان ١٣ م لقدام على خط الحلبة — أقل من ثانية عند ٤٥ كم/س،
       فالعربية كانت بتدخل العمارة في المنحنيات (اتقاس عند x≈102,z≈−342 و x≈180,z≈−262).
       بقى ٣٥ م لقدام، وبنقص المسافة لحد ما كل نقطة على الطريق تبقى **نضيفة من العوائق**
       (opts.clearance من main = clearanceAt). */
    let target = null;
    const clr = opts && opts.clearance;
    if (!offRoute) {
      const maxAhead = Math.max(0, to - at);
      for (const L of [35, 26, 18, 12]) {
        const reach = Math.min(L, maxAhead);
        if (reach < 4) break;
        let ok = true;
        if (clr) {
          const q0 = circuitPointAt(Math.min(to, at + reach));
          /* b890 (مينا): الفحص كان على **نقاط خط الحلبة** بس — والعربية بتمشي على **وتر**
             مستقيم للهدف، فبتخبط في ركن المبنى اللي بينهم. بقى الفحص على الوتر نفسه:
             كل ٤ م على الخط المستقيم من العربية للهدف. */
          const steps = Math.max(3, Math.round(Math.hypot(q0.x - p.x, q0.z - p.z) / 2));   // b891: كل ٢ م بدل ٤
          for (let i = 1; i <= steps; i++) {
            const fx = p.x + (q0.x - p.x) * (i / steps), fz = p.z + (q0.z - p.z) * (i / steps);
            if (clr(fx, fz) > 0) { ok = false; break; }
          }
        }
        if (ok) { target = circuitPointAt(Math.min(to, at + reach)); break; }
      }
    }
    /* b892 (مينا): لما اللاعب يبقى بره المسار (offRoute) كان الهدف = أقرب نقطة **بدون أي فحص**،
       فالعربية تفضل تتخبط في نفس ركن البلوك (x≈102 · z≈−342، والبلوك مركزه 136,−314
       وواجهته الغربية x=104). بقى بندوّر على أول نقطة على المسار **خطها من العربية نضيف**. */
    /* b895 (مينا): لو العربية لاصقة في البلوك، **كل** الوتر بيبقى مش نضيف (هي جوّه هامش
       الأمان) فالكود كان بيرجع لأقرب نقطة من غير فحص ويدخّلها في الحيطة تاني. بقى بنختار
       **أقل وتر مزدحم** بدل ما نرجّع من غير فحص خالص. */
    if (!target && clr) {
      let bestQ = null, bestBad = Infinity;
      for (const off of [0, 10, 20, 30, 40, -10, -20, -30]) {
        const q = circuitPointAt(Math.max(0, Math.min(CUM.len - 1, at + off)));
        const steps = Math.max(3, Math.round(Math.hypot(q.x - p.x, q.z - p.z) / 2));
        let bad = 0;
        for (let i = 1; i <= steps; i++) {
          const fx = p.x + (q.x - p.x) * (i / steps), fz = p.z + (q.z - p.z) * (i / steps);
          if (clr(fx, fz) > 0) bad++;
        }
        if (bad < bestBad) { bestBad = bad; bestQ = q; }
        if (bad === 0) break;
      }
      if (bestQ) target = bestQ;
    }
    if (!target) target = offRoute && closest ? closest : (past && to - at < 8 ? circuitPointAt(Math.max(from, to - 14)) : circuitPointAt(Math.min(to, at + 13)));
    return { x: target.x, z: target.z, offRoute, near, progress: at - start };
  }

  function paintPos(dt, guide) {
    if (!posEl) return;
    /* b435 (خطة ٨٫٢): كان المركز بيتحسب ويتكتب كل فريم — يوميض مع كل تقارب بين عربيتين.
       بقى: حساب كل ٠٫١ ث، وكتابة بس لما المركز الجديد يثبت ٠٫٢٥ ث. */
    posTick += (typeof dt === 'number' ? dt : 0);
    if (posTick >= 0.1) {
      posTick = 0;
      const rows = standings();
      const rank = rows.findIndex((r) => r.you) + 1;
      if (posShown < 1) { posShown = rank; posCand = rank; posCandFor = 0; }   // b435: أول قراءة فورًا — كان بيقف على ٠/٤
      else if (rank !== posShown) {
        if (rank !== posCand) { posCand = rank; posCandFor = 0; }
        else posCandFor += 0.1;
        if (posCandFor >= 0.25 - 1e-6) { posShown = rank; posCandFor = 0; }
      } else { posCand = rank; posCandFor = 0; }
      const posTxt = posShown + '/' + rows.length;
      if (posEl.textContent !== posTxt) posEl.textContent = posTxt;   // b370: كتابة عند التغيّر بس
    }
    const running = state === 'run';
    posEl.style.display = running ? 'block' : 'none';
    if (arrowEl) arrowEl.style.display = running ? 'grid' : 'none';
    if (timeEl) timeEl.style.display = running ? 'block' : 'none';
    if (!running) return;
    const camera = scene.activeCamera;
    if (guide && arrowEl && camera) {
      const p = taxi.root.position, f = camera.getForwardRay(1).direction, right = camera.getDirection(Vector3.Right());
      /* b856: رجعنا أساس الكاميرا — السهم بيتحسب على **إحداثيات الشاشة**، فده الصح للاعب.
         (b855 جرّب أساس اتجاه العربية وطلع مش مطابق للعرض.) الهدف فضل **البوابة** مش نقطة المسار. */
      const gNow = gates[idx] || null;
      const gx = (gNow && Number.isFinite(gNow.x)) ? gNow.x : guide.x;
      const gz = (gNow && Number.isFinite(gNow.z)) ? gNow.z : guide.z;
      const tx = gx - p.x, tz = gz - p.z;
      arrowDeg = Math.round(Math.atan2(right.x * tx + right.z * tz, f.x * tx + f.z * tz) * 180 / Math.PI);
      const engine = scene.getEngine(), w = engine.getRenderWidth(), h = engine.getRenderHeight();
      const anchor = Vector3.Project(new Vector3(p.x, p.y + 2.45, p.z), Matrix.Identity(), scene.getTransformMatrix(), camera.viewport.toGlobal(w, h));
      const rect = engine.getRenderingCanvas().getBoundingClientRect();
      const x = anchor.z >= 0 && anchor.z <= 1 ? rect.left + anchor.x / w * rect.width : rect.left + rect.width / 2;
      const y = anchor.z >= 0 && anchor.z <= 1 ? rect.top + anchor.y / h * rect.height : rect.top + rect.height * 0.45;
      const arrowX = Math.round(Math.max(28, Math.min(innerWidth - 28, x)));
      arrowEl.style.left = arrowX + 'px';
      /* b852 (المالك): السهم كان واقف فوق عداد السرعة («٠ كم/س»). اترفع ٤٧ بكسل لفوق
         وسقفه بقى ٥٨٪ من الشاشة عشان يبقى في مساحة فاضية. */
      /* b853: في الأفقي الرفع الكبير كان بيركب على شريحة الترتيب/الوقت فوق. بقى بينهم وبين
         العربية (حد أدنى ١٥٠ وسقف ٤٥٪ من الشاشة) — بعيد عن العدادات فوق وتحت. */
      arrowEl.style.top = Math.round(Math.max(150, Math.min(innerHeight * .45, y - 70))) + 'px';
      arrowGlyph.style.transform = 'rotate(' + arrowDeg + 'deg)';
      /* b849 (المالك/مينا): السهم كان بيبان بس وقت ما تتوه واللافتة كانت بتقول «ارجع للمسار»
         من غير اتجاه ولا مسافة. بقى مؤشر دايم: البوابة الجاية + المسافة + الاتجاه
         (قدام/يمين/شمال/ورا) — واللاعب يعرف يمين ولا شمال وهو ماشي عادي. */
      const distM = Math.round(Math.hypot(tx, tz));
      const absA = Math.abs(arrowDeg);
      const dirWord = absA <= 35 ? (isEn() ? 'ahead' : 'قدام')
        : (absA >= 145 ? (isEn() ? 'behind' : 'ورا')
          : (arrowDeg > 0 ? (isEn() ? 'right' : 'يمين') : (isEn() ? 'left' : 'شمال')));
      arrowLabel.hidden = false;
      /* b851: شريط فوق بيدي مسافة البوابة (١٨٩م) والسهم بيدي مسافة نقطة المسار (١٣م) —
         رقمين مختلفين في نفس الشاشة بيربكوا. السهم بقى يقول **الاتجاه بس**، والمسافة من الشريط. */
      /* b859 (مينا): «ارجع للمسار» كانت بتطلع والعربية على الطريق (offRoute مش دقيق عند
         التقاطعات). السهم بيقول الاتجاه للبوابة دايمًا — مفيش داعي للبانر ده خالص. */
      /* b893 (الإدارة): المثلث كان بيكرر رقم البوابة اللي العدّاد بيقوله. بقى الاتجاه
         والمسافة بس — «قدام · ٢٣٧ م» — ورقم البوابة في العدّاد لوحده. */
      const label = isEn() ? (dirWord + ' · ' + distM + ' m') : (dirWord + ' · ' + digits(distM) + ' م');
      if (arrowLabel.textContent !== label) arrowLabel.textContent = label;
      arrowEl.classList.toggle('guide-label-left', arrowX > innerWidth / 2 + 5);
      arrowEl.style.color = guide.offRoute ? '#ffd166' : '#51ffb1';
    }
    if (timeEl) {
      const left = timeLimit() - elapsed, warn = (paxMode || elimMode) && left <= 30;
      const tt = warn ? (isEn() ? `Time left ${fmtTime(Math.ceil(left))}` : `فاضل ${fmtTime(Math.ceil(left))}`) : fmtTime(elapsed);
      if (timeEl.textContent !== tt) timeEl.textContent = tt;
      timeEl.classList.toggle('race-time-warning', warn);
    }
  }

  function build(n) {
    dispose();
    gates = [];
    const total = CIRCUIT ? CIRCUIT.pts.length : 0;
    /* b357: خط البداية بقى نقطة ثابتة على الحلبة (-98, -90) بدل «أقرب نقطة للعربية
       لحظة البناء». كان بيخلي الـrestart يقفل العربية على الرصيف اللي واقفة عليه
       (-270,-90) بدل خط البداية، والبوايت تلف معاها فيبقى اتجاه البداية غلط. */
    startIdx = total ? nearestOnCircuit({ x: -98, z: -90 }) : 0;
    const count = n || 8;
    /* b354: البوابات كانت متوزعة بالتساوي على المسار، فبتبان كأنها نفق أزرق على ضلع واحد.
       دلوقتي كل بوابة على جزء مختلف من الحلبة (أركان + منتصفات بكسور مختلفة لكل ضلع)،
       وطول اللفّة زي ما هو — بس مفيش بوابتين على نفس خط النظر. */
    /* البوابة الأولى مش على خط البداية (كانت بتخلي أول بوابة على بعد لفّة كاملة)،
       والتامنة هي خط البداية/النهاية نفسه. */
    /* b421: حواجز فيزيائية على حافتَي المسار — بتتبني مع البوابات وبتتشال في dispose(). */
    if (opts.world && CIRCUIT && CUM.len) {
      try {
        /* b862 (مينا): بنمرّر الشوارع عشان الحواجز ما تقطعش شارع متقاطع (كانت بتسكّر قصر النيل). */
        barriers = buildBarriers(opts.world, opts.RAPIER, { pts: CIRCUIT.pts, cum: CUM.cum, len: CUM.len }, { streets: STREETS });
      } catch (e) { barriers = null; }
    }
    const GATE_FRACS = [0.12, 0.25, 0.38, 0.5, 0.62, 0.75, 0.88, 1.0];
    for (let i = 0; i < count; i++) {
      const frac = count === GATE_FRACS.length ? GATE_FRACS[i] : (i + 1) / count;
      const at = CUM.cum[startIdx] + frac * CUM.len;
      const q = CIRCUIT ? circuitPointAt(at) : { x: 0, z: 0, dx: 0, dz: 1 };
      if (CIRCUIT) {
        // At a turn, use both sides of the gate so its plane spans the path through the corner.
        const a = circuitPointAt(at - 5), b = circuitPointAt(at + 5);
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len > 0.1) { q.dx = (b.x - a.x) / len; q.dz = (b.z - a.z) / len; }
      }
      /* b355: البوابة كانت حلقة/عمود نور. بقت **إطار على عرض الطريق**: عمودين على
         حرف الأسفلت + عارضة فوق على ارتفاع ٥م، مدموجين في ميش واحد (درو كول واحد). */
      const gyaw = Math.atan2(q.dx, q.dz);
      const halfW = Math.max(4.5, (q.roadW || 20) * 0.46);
      const px2 = q.dz, pz2 = -q.dx;              // عمودي على اتجاه المسار
      /* b356: بوابة خط البداية/النهاية مكانتش بتتعمل خالص. العربية بتقف على نفس
         النقطة، فالكاميرا كانت بتبقى جوه الإطار والميش الأزرق الشفاف يغطي نص الشاشة.
         خط النهاية فاضل مرسوم أبيض على الأسفلت. وباقي البوابات اتخنّت وبقى ليها عمق. */
      /* b366: بوابة النهاية مكانتش مرسومة خالص بعد b356، فالمخرج الوحيد كان قايمة الوقفة:
         اللاعب يعدّي خط النهاية من حارة بعيدة، والشرط القديم (٣ م) مايحسبهاش، والعداد يفضل شغال.
         رجعنا نرسمها بإطار أبيض + اتساع الشرط لعرض الإطار نفسه. */
      const isFinishGate = (i === count - 1);
      const POST = 0.55, PH = 5.6, BAR_H = 0.6;
      let landmark = null;
      let gateMesh = null, mat = null;
      {
        const parts = [];
        for (const sgn of [-1, 1]) {
          const post = MeshBuilder.CreateBox('gatePost' + i + (sgn < 0 ? 'L' : 'R'), { width: POST, height: PH, depth: POST }, scene);
          post.position.set(q.x + px2 * halfW * sgn, PH / 2, q.z + pz2 * halfW * sgn);
          post.rotation.y = gyaw;
          parts.push(post);
        }
        const bar = MeshBuilder.CreateBox('gateBar' + i, { width: halfW * 2 + POST, height: BAR_H, depth: POST }, scene);
        bar.position.set(q.x, PH, q.z);
        bar.rotation.y = gyaw;
        parts.push(bar);
        try { gateMesh = Mesh.MergeMeshes(parts, true, true, undefined, false, false); } catch (e) { gateMesh = null; }
        if (!gateMesh) { gateMesh = parts[0]; for (let k = 1; k < parts.length; k++) parts[k].dispose(); }
        gateMesh.name = 'raceGate' + i;
        mat = new StandardMaterial('raceGateMat' + i, scene);
        mat.emissiveColor = isFinishGate ? new Color3(0.95, 1, 0.95) : new Color3(0.2, 0.75, 1); mat.diffuseColor = new Color3(0, 0, 0);
        mat.disableLighting = true; mat.alpha = 0.85; gateMesh.material = mat; gateMesh.isPickable = false; gateMesh.__ct4OwnMat = true;
        meshes.push(gateMesh);
        const ring = MeshBuilder.CreateTorus('raceGateMarker' + i, { diameter: 4.8, thickness: 0.5, tessellation: 24 }, scene);
        ring.rotation.x = Math.PI / 2;
        ring.rotation.y = gyaw;
        ring.position.set(q.x, 8.3, q.z);
        const mast = MeshBuilder.CreateBox('raceGateBeam' + i, { width: .46, height: 20, depth: .46 }, scene);
        mast.position.set(q.x, 20.7, q.z);
        const lm = new StandardMaterial('raceGuideMat' + i, scene);
        lm.emissiveColor = new Color3(.17, 1, .46); lm.disableLighting = true;
        ring.material = mast.material = lm; ring.__ct4OwnMat = true;
        ring.isPickable = mast.isPickable = false;
        landmark = [ring, mast]; meshes.push(ring, mast);
      }
      gates.push({ x: q.x, z: q.z, ring: gateMesh, mat, landmark, dx: q.dx, dz: q.dz, halfW, lapDistance: frac * CUM.len });
    }
    if (!ttMode && !driftMode) buildAI(3);
    myTotal = 0; myLap = 1; lastP = 0;
    rec = []; recAcc = 0; ghostIdx = 0;
    ghostData = null;
    if (ttMode) {
      try { const raw = localStorage.getItem(saveKey(GHOST_KEY())); if (raw) ghostData = JSON.parse(raw); } catch (e) { ghostData = null; }
      try {
        if (!ghostMesh) {
          ghostMesh = MeshBuilder.CreateBox('raceGhost', { width: 1.8, height: 1.15, depth: 4.1 }, scene);
          const gm = new StandardMaterial('raceGhostMat', scene);
          gm.emissiveColor = new Color3(0.35, 0.85, 1); gm.diffuseColor = new Color3(0, 0, 0);
          gm.disableLighting = true; gm.alpha = 0.32; gm.__ct4OwnMat = true;
          ghostMesh.material = gm; ghostMesh.isPickable = false;
        }
        ghostMesh.setEnabled(!!(ghostData && ghostData.s && ghostData.s.length > 1));
      } catch (e) {}
    } else {
      try { if (ghostMesh) ghostMesh.setEnabled(false); } catch (e) {}
    }
    if (!posEl) {
      posEl = document.createElement('div');
      posEl.id = 'racePos';
      posEl.style.cssText = 'position:fixed;top:96px;left:50%;transform:translateX(-50%);z-index:23;' +
        'background:rgba(8,14,22,.78);border:1px solid rgba(120,190,255,.35);border-radius:11px;' +
        'padding:3px 12px;font:800 15px Cairo,system-ui;color:#eaf4ff;direction:ltr;display:none';
      arrowEl = document.createElement('div');
      arrowEl.id = 'raceArrow';
      arrowEl.style.cssText = 'position:fixed;z-index:23;pointer-events:none;' +
        'width:48px;height:48px;border-radius:50%;background:rgba(5,12,18,.86);border:2px solid currentColor;' +
        'display:none;place-items:center;transform:translate(-50%, -50%);color:#51ffb1;font:900 32px system-ui;line-height:1;box-shadow:0 2px 12px #000';
      arrowGlyph = document.createElement('span');
      arrowGlyph.textContent = '▲';
      arrowGlyph.setAttribute('aria-hidden', 'true');
      arrowLabel = document.createElement('span');
      arrowLabel.className = 'race-guide-label';
      arrowLabel.hidden = true;
      arrowEl.append(arrowGlyph, arrowLabel);
      document.body.appendChild(arrowEl);
      timeEl = document.createElement('div');
      timeEl.id = 'raceTime';
      timeEl.style.cssText = 'position:fixed;top:96px;left:50%;transform:translateX(-50%) translateX(76px);z-index:23;' +
        'background:rgba(8,14,22,.78);border:1px solid rgba(120,190,255,.35);border-radius:11px;' +
        'padding:3px 12px;font:800 15px Cairo,system-ui;color:#eaf4ff;direction:ltr;display:none';
      document.body.appendChild(timeEl);
      document.body.appendChild(posEl);
    }
    paintPos();
    /* b376: «خط البداية» كان بوكس أبيض فلات 1.6م × عرض الطريق — الأبعاد كانت معكوسة،
       فطلع شريط كريمي طوله ١٨م ماشي مع العربية (اللي مينا شافه في اللقطات) بدل خط عرضي.
       بقى خط شطرنج حقيقي على عرض الأسفلت، عمقه ٢م، نص متر عالي عن الأرض. */
    if (CIRCUIT && total) {
      const s0 = CIRCUIT.pts[startIdx];
      const lineW = (s0.roadW || 20) * 0.92;
      finishMesh = MeshBuilder.CreateBox('raceFinishLine', { width: lineW, height: 0.05, depth: 2.0 }, scene);
      finishMesh.position.set(s0.x, 0.04, s0.z);
      finishMesh.rotation.y = Math.atan2(s0.dx, s0.dz);
      finishMat = new StandardMaterial('raceFinishMat', scene);
      finishMat.zOffset = -2;
      finishMat.diffuseColor = new Color3(1, 1, 1);
      finishMat.emissiveColor = new Color3(0.5, 0.5, 0.5);
      try {
        const tex = new DynamicTexture('raceFinishTex', { width: 256, height: 32 }, scene, false);
        const ctx = tex.getContext();
        const cols = 16, rows = 2, cw = 256 / cols, ch = 32 / rows;
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          ctx.fillStyle = ((r + c) % 2) ? '#101418' : '#f2f4f6';
          ctx.fillRect(c * cw, r * ch, cw, ch);
        }
        tex.update(false);
        tex.wrapU = 0; tex.wrapV = 0;
        finishMat.diffuseTexture = tex; finishMat.emissiveTexture = tex;
      } catch (e) {}
      finishMesh.material = finishMat; finishMesh.isPickable = false; finishMesh.__ct4OwnMat = true;
      meshes.push(finishMesh);
    }
  }

  function dispose() {
    /* b367: كان بيمسح مادة أي ميش في القايمة — والخصوم `createInstance` من ميش المرور
       المشترك، فمسح المادة بيضرب كل عربيات المرور في المدينة بعد أول سباق.
       بقى بيمسح بس المواد اللي السباق نفسه عملها (البوابات وخط النهاية). */
    for (const m of meshes) { try { if (m.__ct4OwnMat && m.material) m.material.dispose(); } catch (e) {} try { m.dispose(); } catch (e) {} }
    meshes = []; gates = []; finishMesh = null; finishMat = null;
    if (barriers) { try { barriers.dispose(); } catch (e) {} barriers = null; }
    for (const a of ai) { if (a.rb && PH) { try { PH.removeRigidBody(a.rb); } catch (e) {} a.rb = null; } if (a.body) a.body.dispose(); if (a.cabin) a.cabin.dispose(); }
    ai = [];
    /* b367: كان بيخفي شيب المركز بس — السهم والمؤقت كانوا بيفضلوا عايمين على الشاشة
       لو اللاعب قفل السباق من قايمة الوقفة (مفيش paintPos بعده). */
    if (posEl) posEl.style.display = 'none';
    if (arrowEl) arrowEl.style.display = 'none';
    if (timeEl) timeEl.style.display = 'none';
  }

  function resetGateTracker() { lastAlong = null; }
  function highlight() {
    for (let i = 0; i < gates.length; i++) {
      for (const mesh of gates[i].landmark || []) mesh.setEnabled(i === idx);
      if (!gates[i].mat) continue;
      if (i === gates.length - 1) continue;   // بوابة النهاية بيفضل لونها الأبيض
      const on = i === idx;
      gates[i].mat.emissiveColor = on ? new Color3(0.25, 1, 0.5) : new Color3(0.18, 0.5, 0.8);
    }
  }

  /* b422: «محاولة ١/٣» جنب زر السباق — بيتحدّث عند البداية والنهاية والخروج. */
  function syncAttempts() {
    try { if (hud && hud.setRaceAttempts) hud.setRaceAttempts(racesToday(), raceCap()); } catch (e) {}
  }
  function start(nLaps, mode, force) {
    /* b422 (طلب المالك): المحاولة بتتعد عند GO، والرابعة بتتمنع — مش خصم ٣٠٪. */
    /* b704: تحدي الزمن مسموح بعد حد المحاولات — مابيدفعش جايزة مركز أصلًا (ttMode). */
    if (!force && racesToday() >= raceCap()) {
      /* b699 (خطة كلود #6): بدل «تعال بعدين» — عدّاد للسباق الجاي + عرض تحدي الزمن بضغطة. */
      try {
        if (hud && hud.toast) {
          const lbl = nextRaceLabel();
          const canExtra = extrasToday() < EXTRA_MAX;
          const msg = canExtra
            ? (isEn() ? 'Attempts used up — tap for an extra attempt' : 'المحاولات خلصت — دوس هنا لمحاولة إضافية')
            : (isEn() ? ('Next race in ' + lbl + ' — tap for Time Trial') : ('سباق جاي بعد ' + lbl + ' — دوس هنا لتحدي الزمن'));
          hud.toast(msg, 6500, 'warn', 'racecap', () => {
            try {
              if (extrasToday() < EXTRA_MAX) { addExtra(); start(1, 'circuit', true); }
              else start(1, 'tt', true);
            } catch (e) {}
          });
        }
      } catch (e) {}
      syncAttempts();
      return false;
    }
    clearTimeout(finishTimer);finishTimer=0;
    ttMode = mode === 'tt';
    rushMode = mode === 'rush';
    driftMode = mode === 'drift';
    elimMode = mode === 'elim';
    paxMode = mode === 'pax';
    paxDamage = 0; paxLastDamage = paxMode ? currentDamage() : 0; paxResult = null;
    elimOut = []; elimHistory = []; elimFinal = null; elimPlayerOut = false;
    rivalHits = 0; lastRivalHit = -9; paceRef = 0; paceDone = false; paceMark = null;
    if (driftMode) { driftScore = 0; driftT = DRIFT_SEC; }
    rushT = rushMode ? RUSH_ADD : 0;
    laps = elimMode ? 3 : (nLaps || 1);   // b832: السباق بقى لفّة واحدة (كان ٢ = ١٦ بوابة ≈ ١٣ دقيقة)
    finishOrder = [];
    for (const k of Object.keys(finishTimes)) delete finishTimes[k];
    gatesCrossed = 0;
    bestLoaded = false;
    build(8);
    /* b347: العربية بتتحط على خط البداية بالظبط في اتجاه المسار — من غير كده كانت
       بتبدأ على بعد ١٩٠م من الحلبة والخصوم بيسابقوا لوحدهم. */
    /* b435 (٨٫٧): لقطة موضع العربية قبل النقل لخط البداية — بترجع في stop().
       لو فيه لقطة قديمة (العب تاني) بنسيبها، عشان الرجوع يبقى لمكان ما قبل أول سباق. */
    if (!preSnap) {
      try { const t = taxi.body.translation(); const r = taxi.body.rotation(); preSnap = { x: t.x, y: t.y, z: t.z, q: { x: r.x, y: r.y, z: r.z, w: r.w } }; } catch (e) { preSnap = null; }
    }
    try {
      const q0 = CIRCUIT ? CIRCUIT.pts[startIdx] : null;
      if (q0 && taxi && taxi.body) {
        const ahead = circuitPointAt(CUM.cum[startIdx] + 12);
        const yaw0 = Math.atan2(ahead.x - q0.x, ahead.z - q0.z);
        taxi.body.setTranslation({ x: q0.x, y: 0.85, z: q0.z }, true);
        taxi.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        taxi.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        taxi.body.setRotation({ x: 0, y: Math.sin(yaw0 / 2), z: 0, w: Math.cos(yaw0 / 2) }, true);
        try { taxi.root.position.set(q0.x, taxi.root.position.y, q0.z); } catch (e) {}
        /* b857 (مينا): بنفضّي المرور حوالين نقطة البداية — العربية كانت بتظهر جوّه عربية
           مرور فتاخد ضرر ٦٪ وتمشي لورا قبل ما اللاعب يلمس حاجة. */
        try { if (opts.traffic && opts.traffic.clearNear) opts.traffic.clearNear(q0.x, q0.z, 14); } catch (e) {}
        /* وكمان نمسح أي ضرر متبقّي من محاولة سابقة — السباق بيبدأ نضيف. */
        try { if (opts.resetDamage) opts.resetDamage(); } catch (e) {}
      }
    } catch (e) {}
    idx = 0; lap = 1; state = 'count'; cd = TOTAL_CD; t0 = 0; lastAlong = null; elapsed = 0; lastGateAt = 0; gateDistRef = Infinity; noProgAt = 0; lastTick = 0; missedAt = 0;
    posTick = 0; posShown = 0; posCand = 0; posCandFor = 0;
    tPress = -1; heldSince = -1; perfectStart = false; bogLeft = 0; firstRivalAt = 0; manualResets = 0; autoResets = 0; goShownAt = 0; cd = TOTAL_CD;
    lamps(1);
    try { opts.traffic && opts.traffic.pauseAll && opts.traffic.pauseAll(); } catch (e) {}
    highlight();
    /* b358: السهم ما كانش بيتحسب غير في حالة run، فطول العد التنازلي كان بيفضل على
       آخر قيمة من سباق قديم (‏-١٧٩°). العربية بتقف على خط البداية متّجهة للبوابة
       الأولى، فالقيمة الصح صفر من أول لحظة. */
    arrowDeg = 0;
    if (arrowEl) { arrowGlyph.style.transform = 'rotate(0deg)'; arrowLabel.hidden = true; }
    if (actions) actions.hidden = true;
    if (retry) { retry.hidden = false; retry.onclick = null; }
    if (leave) leave.onclick = null;
    if (menuBtn) { menuBtn.hidden = false; menuBtn.onclick = null; }
    if (box) box.classList.remove('cardmode');
    try { document.body.classList.remove('cardup'); } catch (e) {}
    if (sub) sub.style.whiteSpace = '';
    countdownText();
    if (box) box.hidden = false;
    // لوحة «اختار راكب» مالهاش لازمة وسط السباق
    try { document.body.classList.add('racing'); } catch (e) {}
    /* b407: سطر المشوار كان بيكرر نفس كلام صندوق العد التنازلي تحته بالظبط — بيتشال
       والعد التنازلي هو اللي بيقول القواعد. */
    if (hud.setJob) hud.setJob('');

  }

  function stop() {
    clearTimeout(finishTimer);finishTimer=0;
    state = 'idle'; dispose();
    /* b435 (٨٫٧): استعادة موضع العربية اللي كانت فيه قبل السباق — السباق بينقلها
       لخط البداية، فمن غير كده اللاعب بيفضل مرمي على الحلبة بعد ما يخرج. */
    if (preSnap) {
      try {
        const P = preSnap;
        taxi.body.setTranslation({ x: P.x, y: P.y, z: P.z }, true);
        taxi.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        taxi.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        taxi.body.setRotation(P.q, true);
        try { taxi.root.position.set(P.x, taxi.root.position.y, P.z); } catch (e) {}
      } catch (e) {}
      preSnap = null;
    }
    lamps(-1);
    try { opts.traffic && opts.traffic.resumeAll && opts.traffic.resumeAll(); } catch (e) {}
    try { document.body.classList.remove('racing'); } catch (e) {}
    if (box) { box.hidden = true; box.classList.remove('cardmode'); }
    try { document.body.classList.remove('cardup'); } catch (e) {}
    if (actions) actions.hidden = true;
    if (hud.setJob) hud.setJob(isEn() ? 'Waiting for a new trip…' : 'استنى مشوار جديد…');
    /* b408: توست الاستعادة كان بيفضل ظاهر شوية بعد «ارجع للسواقة» — بيتشال مع الخروج. */
    try { hud.hideToastGroup && hud.hideToastGroup('rescue'); } catch (e) {}
    /* b841 (مينا): الخروج من السباق (leave) ما كانش بيمرّ على finish/fail — فالورشة كانت
       بتفضل بفلوس واللاعب بيتقفل عليه. الإصلاح المجاني بقى بعد أي نهاية: إكمال أو خسارة أو خروج. */
    try { setTimeout(afterRaceFix, 50); } catch (e) {}
  }

  /* b426 (٨٫٢): الفشل له سبب — والسبب بيظهر في الكارت. */
  let firstRivalAt = 0, manualResets = 0, autoResets = 0;
  /* b820 (الإدارة): بعد أي سباق، لو الضرر عالي والمحفظة مش مغطّية التصليح، الورشة
     بتصلّحها ببلاش — اللاعب مايتقفلش عليه (ضرر ١٠٠٪ + محفظة ٣٨ + تصليح ١٨٨ = سوفت لوك). */
  function afterRaceFix() {
    try { if (opts.freeFixAfterRace) opts.freeFixAfterRace(); } catch (e) {}
  }
  function fail(reason) {
    try { setTimeout(afterRaceFix, 50); } catch (e) {}
    if (driftMode) return;   // b762: تحدي الدريفت بيخلص بالوقت بس، مش بفشل سباق
    if (state !== 'run') return null;
    return finish(elapsed, 0, { dnf: true, reason });
  }
  /* b887 (مينا): لما خصم (kinematic) يدخل جوه جسمك، Rapier بيطردك — بنسقّف السرعة في
     main، والدالة دي بتدفع العربية بره الخصم برفق عشان ما ترجعش تتزنق كل فريم. */
  function nudgeOffRival() {
    try {
      const p = taxi.root.position;
      for (const a of ai) {
        if (!a || !a.rb) continue;
        const t = a.rb.translation();
        const dx = p.x - t.x, dz = p.z - t.z;
        const d = Math.hypot(dx, dz);
        if (d < 3.4) {
          const nx = d > 0.001 ? dx / d : 1, nz = d > 0.001 ? dz / d : 0;
          const cur = taxi.body.translation();
          taxi.body.setTranslation({ x: cur.x + nx * 0.12, y: cur.y, z: cur.z + nz * 0.12 }, true);
          const lv = taxi.body.linvel();
          taxi.body.setLinvel({ x: lv.x + nx * 1.2, y: lv.y, z: lv.z + nz * 1.2 }, true);
          return { pushed: true, d: +d.toFixed(2) };
        }
      }
    } catch (e) {}
    return { pushed: false };
  }
  function noteReset(kind) {
    if (state !== 'run') return { counted: false };
    if (kind === 'auto') { autoResets++; if (autoResets > RACE_CFG.reset.maxAuto) { fail('stuck'); return { counted: true, failed: true }; } }
    else { manualResets++; if (manualResets > RACE_CFG.reset.maxManual) { fail('resets'); return { counted: true, failed: true }; } }
    return { counted: true, manual: manualResets, auto: autoResets };
  }
  function inputScale() { return bogLeft > 0 ? CNT.bogMul : 1; }
  function noteInput(inp) {
    if (state !== 'count' || !inp) return;
    const t = TOTAL_CD - cd;                    // ثواني من بداية العد
    const on = (inp.throttle || 0) > 0.05;
    if (on && heldSince < 0) { heldSince = t; if (tPress < 0) tPress = t; }
    else if (!on) { heldSince = -1; }
  }
  /* b789/b793 (الإدارة): معايرة سرعات الخصوم على سرعة اللاعب نفسه — مرة واحدة في السباق.
     بنقيس إيقاع اللاعب الحقيقي (مسافة على المسار ÷ زمن) من الثانية ٨ للثانية ٣٠ —
     من غير لحظة الانطلاق — والمتصدّر بيمشي أبطأ من الإيقاع ده ٢٪ (٢–٣ ث في اللفة لصالح
     اللاعب)، والتاني والتالت أبطأ. فيه سقف ثابت RIVAL_MAX فلاعب سريع بيسبق بجد،
     والتغيير بيتم على ٢–٣ ث مش في فريم. اللاعب الواقف مش بيعاير فالإقصاء بيفضل في وقته. */
  function calibratePace() {
    if (paceDone || !CUM.len || !ai.length) return;
    if (!paceMark) { if (elapsed >= 8) paceMark = { t: elapsed, d: myTotal }; return; }
    if (elapsed - paceMark.t < 22) return;
    const v = (myTotal - paceMark.d) / (elapsed - paceMark.t);
    if (!(v > 4)) { paceMark = null; return; }          // واقف/بطيء جدًا: نجرب بعدين
    paceDone = true;
    paceRef = v;
    for (let i = 0; i < ai.length; i++) {
      const a = ai[i];
      const want = Math.min(RIVAL_MAX, v * (0.98 - i * 0.03));
      a.speedTarget = Math.max(6.5, want);
    }
  }

  // Every lap is resolved when the first active racer crosses its line, whichever racer it is.
  function resolveElimination() {
    if (!elimMode || state !== 'run' || !CUM.len || !gates.length) return;
    const round = elimHistory.length + 1;
    if (round > laps) return;
    const rows = standings();
    const reached = rows.some((r) => r.you ? gatesCrossed >= round * gates.length : r.total >= round * CUM.len);
    if (!reached || rows.length < 2) return;
    const last = rows[rows.length - 1], survivors = rows.slice(0, -1);
    const id = last.id;
    elimHistory.push({ lap: round, out: id, remaining: survivors.length, elapsed: +elapsed.toFixed(2) });
    if (!last.you) {
      const k = Number(id.slice(2)), a = ai[k];
      a.out = true;
      a.body?.setEnabled(false); a.cabin?.setEnabled(false); a.rb?.setEnabled(false);
      elimOut.push(k);
    }
    // A driver who is a full lap behind the leader is no longer racing, even if a rival is farther back.
    const lapped = !last.you && rows[0].total - myTotal >= CUM.len;
    if (last.you || lapped || survivors.length === 1 || round === laps) {
      elimFinal = survivors.map((row) => row.id).concat(elimHistory.map((entry) => entry.out).reverse());
      const place = elimFinal.indexOf('me') + 1;
      if (last.you || lapped) {
        elimPlayerOut = true;
        finish(elapsed, place, { dnf: true, reason: lapped ? 'lapped' : 'elim' });
      }
      else finish(elapsed, place);
      return;
    }
    // Show the actual racer name and active count, with one toast per resolved lap.
    hud.toast?.(isEn() ? `${nmOf(id)} is out · ${survivors.length} left` : `${nmOf(id)} خرج · فاضل ${survivors.length}`, 3500, 'warn', 'elim');
  }

  function finish(secs=elapsed, forcePlace=0, flags={}) {
    try { setTimeout(afterRaceFix, 50); } catch (e) {}
    if(state!=='run')return null;
    /* b484 (مراجعة كلود): الحالة كانت بتتكتب 'done' بعد الدفع. لو أي حاجة في نص
       finish() رميت (دفع/كتابة أفضل زمن)، السباق يفضل 'run' والفريم اللي بعده
       بينادي finish تاني — يعني احتمال دفع مرتين. الحالة بتتقفل هنا فورًا. */
    state='done';
    goShownAt = 0;
    lamps(-1);
    /* b419 (خطة كلود — قسم ٩): حالة الفشل (DNF) = بدون جايزة وبدون مكافأة سرعة. */
    const dnf = !!flags.dnf;
    if (driftMode) {
      const sc = Math.round(driftScore), prevD = readDriftBest(), recD = sc > prevD;
      if (recD) writeDriftBest(sc);
      if (box) box.hidden = false;
      if (big) { big.classList.remove('rnum'); big.style.direction = isEn() ? 'ltr' : 'rtl'; big.innerHTML = (isEn() ? 'Drift Challenge' : 'تحدي الدريفت') + '<br><span style="font-size:.62em;font-weight:700;white-space:nowrap">' + digits(sc) + (isEn() ? ' pts' : ' نقطة') + '</span>'; }
      if (sub) { sub.style.direction = isEn() ? 'ltr' : 'rtl'; sub.textContent = (isEn() ? 'Best: ' : 'أحسن نتيجة: ') + digits(Math.max(prevD, sc)) + (recD ? (isEn() ? ' · new record' : ' · رقم جديد') : ''); }
      if (posEl) { posEl.textContent = ''; posEl.style.display = 'none'; }
      if (timeEl) { timeEl.textContent = ''; timeEl.style.display = 'none'; }
      try { document.body.classList.add('cardup'); } catch (e) {}
      if (arrowEl) arrowEl.style.display = 'none';
      /* b765 (المالك): الأزرار كانت بتطلع مستطيلات فاضية — نصوصها بتتكتب في آخر finish()
         العادي، وإحنا بنرجع قبلها. بقت تتكتب هنا، وزرار الإعادة بيعيد الدريفت مش سباق عادي. */
      if (retry) { retry.textContent = isEn() ? 'Drift again' : 'دريفت تاني'; retry.onclick = () => { try { start(1, 'drift', true); } catch (e) {} }; }
      if (leave) { leave.textContent = isEn() ? 'Back to driving' : 'ارجع للسواقة'; leave.onclick = () => { try { stop(); } catch (e) {} }; }
      if (menuBtn) { menuBtn.textContent = isEn() ? 'Main menu' : 'القائمة الرئيسية'; menuBtn.onclick = () => { try { stop(); opts.onMenu?.(); } catch (e) {} }; }
      if (actions) actions.hidden = false;
      if (box) box.classList.add('cardmode');
      return { drift: sc, record: recD };
    }
    if (paxMode) {
      // A race is complete only when every gate in every lap was crossed.
      samplePaxDamage();
      finishedSeconds = secs;
      const required = gates.length * laps;
      const progress = required ? Math.min(1, gatesCrossed / required) : 0;
      const complete = !dnf && progress === 1;
      const field = ai.length + 1;
      const place = complete
        ? (forcePlace || 1 + finishOrder.filter((id) => id !== 'me').length)
        : (forcePlace || standings().findIndex((row) => row.you) + 1);
      const cap = field > 1 && place === field ? 4 : 5;
      const stars = Math.min(cap, Math.round(5 * progress * (1 - paxDamage)));
      const tip = complete ? stars * PAX_TIP_PER_STAR : 0;
      if (tip > 0 && jobs && jobs.addMoney) commitReward(jobs.addMoney, tip);
      if (box) { box.hidden = false; box.classList.add('cardmode'); }
      const starsTxt = '★'.repeat(stars) + '☆'.repeat(5 - stars);
      if (big) { big.classList.remove('rnum'); big.style.direction = isEn() ? 'ltr' : 'rtl'; big.innerHTML = (isEn() ? 'Passenger rating' : 'تقييم الراكب') + '<br><span style="font-size:.62em;font-weight:700;white-space:nowrap">' + starsTxt + '</span>'; }
      if (sub) {
        sub.style.direction = isEn() ? 'ltr' : 'rtl'; sub.style.whiteSpace = 'pre-line';
        const status = complete ? '' : (isEn() ? 'Passenger unhappy · We didn’t arrive' : 'الراكب مش راضي · ما وصلناش');
        const reason = flags.reason === 'timeout' ? (isEn() ? 'Time is up' : 'الوقت خلص') : '';
        const checkpoint = (isEn() ? 'Gates ' : 'البوابات ') + digits(gatesCrossed) + '/' + digits(required);
        const tipText = (isEn() ? 'Tip ' : 'إكرامية ') + digits(tip) + (isEn() ? ' EGP' : ' ج.م');
        const damageText = (isEn() ? 'Race damage ' : 'ضرر السباق ') + digits(Math.round(paxDamage * 100)) + '%';
        sub.textContent = [status, reason, checkpoint + ' · ' + damageText, tipText + (place > 0 ? (isEn() ? ' · Place ' : ' · المركز ') + digits(place) + '/' + digits(field) : '')].filter(Boolean).join('\n');
      }
      if (posEl) { posEl.textContent = ''; posEl.style.display = 'none'; }
      if (timeEl) { timeEl.textContent = ''; timeEl.style.display = 'none'; }
      try { document.body.classList.add('cardup'); } catch (e) {}
      if (arrowEl) arrowEl.style.display = 'none';
      if (retry) { retry.textContent = isEn() ? 'Race again' : 'السباق تاني'; retry.onclick = () => { try { start(laps, 'pax', true); } catch (e) {} }; }
      if (leave) { leave.textContent = isEn() ? 'Back to driving' : 'ارجع للسواقة'; leave.onclick = () => { try { stop(); } catch (e) {} }; }
      if (menuBtn) { menuBtn.textContent = isEn() ? 'Main menu' : 'القائمة الرئيسية'; menuBtn.onclick = () => { try { stop(); opts.onMenu?.(); } catch (e) {} }; }
      if (actions) actions.hidden = false;
      paxResult = { pax: true, stars, tip, complete, damage: paxDamage, place, gatesCrossed, required, reason: flags.reason || null };
      return paxResult;
    }
    if (elimMode && !elimFinal) elimFinal = standings().map((row) => row.id).concat(elimHistory.map((entry) => entry.out).reverse());
    const walletBefore=jobs.money();
    finishedSeconds=secs;
    recordFinish('me', secs);
    /* b366: سلّم ثابت لكل مركز بدل المضاعفات — اللاعب يعرف رقمه قبل ما يبدأ.
       الأول في ٨٥ث = ٥٧٠ · الرابع في ١٣٠ث = ١٢٠ (فرق ٤.٧× بدل ٣.٢×). */
    const placePrize = [150, 100, 70, 40];   // b387: كانت [500,300,200,120] — ٤٠× أسرع من المشوار
    const myPlaceFixed = elimMode && elimFinal ? elimFinal.indexOf('me') + 1 : (forcePlace > 0 ? forcePlace : 0);
    const myIdx = Math.max(0, (myPlaceFixed || (finishOrder.indexOf('me') + 1)) - 1);
    /* b423 (مينا): المركز الرابع المكتمل معناه التلاتة سبقوه — لازم يظهروا خلّصوا
       بأزمنتهم، مش «لسه بيسابقوا». القسر بالمركز للفحص بس؛ في اللعب الحقيقي
       finishOrder بيتكتب من نفس مسار الخصوم. */
    if (myPlaceFixed > 1 && !elimMode) {
      const ahead = [];
      for (let i = 0; i < myPlaceFixed - 1 && i < ai.length; i++) ahead.push('ai' + i);
      if (ahead.length) {
        finishOrder = ahead.concat(['me']);
        ahead.forEach((id, i) => { finishTimes[id] = Math.max(1, secs - (ahead.length - i) * 2.5); });
      }
    }

    /* ٩٫٣ + b524 (مراجعة كلود): مكافأة السرعة = min(speedBonusMax, round((par − الزمن) × speedPerSec))،
       وpar = (طول اللفّة ÷ parSpeed) × (اللفّات ÷ ٢). كانت طول اللفّة بس، فالسباق
       بلفّتين كان بياخد مكافأة أكبر من مستحقّه. */
    const RC = RACE_CFG.rewards;
    const par = CUM.len ? (CUM.len / RACE_CFG.parSpeed) * (Math.max(1, laps) / 2) : 0;
    const speedBonus = par > 0 ? Math.min(RC.speedBonusMax, Math.round(Math.max(0, par - secs) * RC.speedPerSec)) : 0;
    /* b525 (المالك): سقف الزمن المستحيل — لازم يتعرّف **قبل** newRecord (كان بعديه
       فبيرمي TDZ: Cannot access before initialization). أسرع زمن ممكن فيزيائيًا =
       إجمالي المسار ÷ أقصى سرعة (بالتربو). أقل من كده = مفيش مكافأة ومفيش أفضل زمن. */
    const maxMps = (RACE_CFG.car.vmaxKmh * RACE_CFG.car.vmaxTurboMul) / 3.6;
    const minPossibleSec = (CUM.len && maxMps > 0) ? (CUM.len * Math.max(1, laps)) / maxMps : 0;
    const impossible = minPossibleSec > 0 && secs < minPossibleSec * 0.99;
    const prevBest = ensureBest();
    const newRecord = !dnf && !impossible && (prevBest === null || secs <= prevBest - RC.pbMinGapSec);
    const pbBonus = newRecord ? RC.pb : 0;
    const perfectBonus = (!dnf && perfectStart) ? RACE_CFG.rewards.perfectStart : 0;
    /* b636 (المالك): Time Trial مابيدفعش جايزة مركز ومابيدفعش بداية مثالية.
       بيدفع: مكافأة رقم قياسي (مرة واحدة عند تحسّن حقيقي) + مكافأة سرعة **بس لو**
       الزمن أفضل من أفضل زمنه هو على نفس الحلبة. كده TT تمرين مش ماكينة فلوس. */
    const ttFaster = ttMode && !dnf && !impossible && (prevBest === null || secs < prevBest);
    const placePart = ttMode ? 0 : (placePrize[Math.min(myIdx, 3)] || 40);
    const speedPart = ttMode ? (ttFaster ? speedBonus : 0) : speedBonus;
    const pbPart = ttMode ? (ttFaster ? RC.pb : 0) : pbBonus;
    const perfPart = ttMode ? 0 : perfectBonus;
    const basePrize = placePart + speedPart + pbPart + perfPart;
    const consolation = dnf && !elimMode ? consolationPrize(gatesCrossed) : 0;
    let prize = dnf ? consolation : basePrize;
    if (impossible) prize = 0;
    if (dnf) bumpFails();
    if (flags && typeof flags.reward === 'number') prize = Math.max(0, Math.round(flags.reward));   // b661: جايزة من الفحص
    if (prize > 0) commitReward(jobs.addMoney, prize);
    let cupRes = null;
    try { if (cup && !cup.done && !dnf && !impossible) cupRes = cupAfterRace(myIdx + 1); } catch (e) { cupRes = null; }
    /* b422: bumpRaces() هنا كان بيسجّل محاولة تانية عند خط النهاية — السباق الواحد
       كان بياكل محاولتين (مينا شافت ٤ طوابع لسباقين). العدّ بقى عند GO بس. */
    const isBest = newRecord;
    if (isBest) { best = secs; writeBest(best); }
    syncAttempts();
    /* b349: ماكنش المفروض نشيل 'racing' هنا — أنظمة التاكسي كانت بترجع تظهر
       فوق شاشة النتيجة (سطر «قرب ٤٥ م · وقف جوه الدايرة»). بتتشال في stop(). */
    if (box) { box.hidden = false; box.classList.add('cardmode'); }   // b769: الكارت في نص الشاشة
    try { document.body.classList.add('cardup'); } catch (e) {}
    const myPlace = myPlaceFixed || (finishOrder.indexOf('me') + 1);
    const totalRacers = ai.length + 1;
    /* b367: السطر كان طويل فـ«ث» كانت بتنزل سطر لوحدها. بقى سطرين مقصودين. */
    if (big) big.classList.remove('rnum');
    /* b423: اتجاه الكارت بيتحدد من اللغة صراحةً — كان بيورث اتجاه من حاوية فوق،
       فسطر «المركز · الزمن» كان بيترتب LTR والأرقام تبان مقلوبة. */
    if (big) big.style.direction = isEn() ? 'ltr' : 'rtl';
    if (sub) sub.style.direction = isEn() ? 'ltr' : 'rtl';
    /* ٦٫٦: كارت النتيجة لكل مركز — مش «كسبت/خسرت» على كل حاجة. */
    const HEAD = isEn()
      ? ['Congrats! You won', 'Nice! 2nd place', 'Good! 3rd place', 'Better next time']
      : ['مبروك! أنت الأول', 'حلو أوي! المركز التاني', 'كويس! المركز التالت', 'المرّة الجاية أحسن'];
    /* b434 (المالك): السباق الفاشل كان بيطلع «مبروك! أنت الأول» لو اللاعب فشل وهو لسه
       متصدّر — تهنئة بفوز وتحتها «مفيش جايزة» في نفس الكارت. الفشل عنوانه الفشل. */
    const elimOutCard = elimMode && (flags.reason === 'elim' || flags.reason === 'lapped');
    /* b899 (الإدارة/مينا): كارت النهاية كان بيكتب «مفيش جايزة» وتحته ترتيب أربعة كامل —
       مش مفهوم. السبب بيتكتب في سطر تحته؛ العنوان بقى «السباق خلص». */
    /* b909 (الإدارة): لما الجولة تخلص بالتدمير، العنوان يقول «العربية اتدمرت» مش «خرجت». */
    const heading = elimOutCard ? (isEn() ? 'You were eliminated' : 'خرجت في الإقصاء')
      : (dnf && flags.reason === 'wrecked') ? (isEn() ? 'Your car was wrecked' : 'العربية اتدمرت')
      : dnf ? (isEn() ? 'Race over' : 'السباق خلص') : (HEAD[Math.min(myPlace, 4) - 1] || HEAD[3]);
    const REASON = isEn()
      /* b434 (٨٫٢): كل سبب بكلامه — stuck كان بيطلع نفس نص resets */
      ? { timeout: 'Out of time', behind: 'You fell behind the pack', resets: 'Out of resets', stuck: 'Your car got stuck', elim: 'Eliminated', nogate: 'No gate crossed', wrecked: 'Your car was wrecked' }
      : { timeout: 'الوقت خلص', behind: 'اتأخرت عن الباقي', resets: 'استنفدت محاولات الرجوع', stuck: 'العربية علقت', elim: 'خرجت في الإقصاء', nogate: 'مفيش بوابة اتعدت', wrecked: 'العربية اتدمرت' };
    const failReason = dnf ? (flags.reason === 'lapped' ? (isEn() ? 'The leader was a full lap ahead' : 'المتصدّر سبقك بلفّة كاملة') : (REASON[flags.reason] || REASON.behind)) : '';
    /* b436 (المالك): المركز رجع في هيدر كارت الفشل — اللي اتشال هو سطر التكرار مش المركز.
       اللاعب اللي بيبص على الهيدر لازم يشوف مركزه، حتى لو السباق فشل. */
    /* b625 (المالك): الوحدة كانت بتنزل سطر لوحدها — الوقت ووحدته بقوا كتلة واحدة مش بتنكسر. */
    const nbw = (t) => '<span class="nb" style="white-space:nowrap">' + t + '</span>';
    /* b661: سطر المركز+الوقت أصغر وnowrap، والوحدة مربوطة بالرقم — كانت بتنزل سطر لوحدها. */
    if (big) big.innerHTML = heading + '<br><span style="font-size:.62em;font-weight:700;white-space:nowrap">' + (isEn()
      ? ((dnf ? 'DNF' : nbw('P' + myPlace + ' / ' + totalRacers)) + ' · ' + nbw(secs.toFixed(1) + '&nbsp;s'))
      : ((dnf ? ((flags.reason === 'wrecked') ? '' : (isEn() ? 'out' : 'خرجت')) : ('المركز ' + nbw(digits(myPlace)) + ' من ' + nbw(digits(totalRacers)))) + ' · ' + nbw(digits(secs.toFixed(1)) + '&nbsp;ث'))) + '</span>';
    if (posEl) { posEl.textContent = myPlace + '/' + totalRacers; if (elimMode) posEl.style.display = 'none'; }
    if (timeEl) { timeEl.textContent = fmtTime(secs); if (elimMode) timeEl.style.display = 'none'; }
    if (arrowEl) arrowEl.style.display = 'none';
    if (sub) {
      /* b348: ترتيب الوصول — مين وصل الأول فعلاً */
      const rest = ai.map((a, i) => ({ id: 'ai' + i, total: a.total })).sort((x, y) => y.total - x.total);
      /* b423: جدول الترتيب بيظهر لكل واحد مركزه وزمنه — اللي خلّص بزمنه، واللي لسه
         بيسابق برقمه. سطر «١. أنت» اللي كان فوق بقى مكرر مع العنوان فاتشال. */
      const lines = [];
      let rowNo = 0;   // b875 (مينا): بعد شيل سطر اللاعب كان الجدول بيبدأ من ٢ — بقى ترقيم متسلسل
      (elimMode ? elimFinal : finishOrder).forEach((id, i) => {
        /* b870 (مينا): في الخسارة ترتيبك مالوش لازمة في الجدول — انت خارج السباق. */
        rowNo++;   // b903 (مينا): اللاعب بقى داخل الجدول دايمًا — كان بيتشال في الخسارة
        const t = finishTimes[id];
        const out = elimMode ? elimHistory.find((entry) => entry.out === id) : null;
        /* b909 (مينا): متسابق خلّص من غير وقت مسجّل كان بيطلع من غير أي حاجة — بقى «خلص». */
        const suffix = out ? (isEn() ? ` · out on lap ${out.lap}` : ` · خرج في اللفة ${out.lap}`)
          : (!elimMode && typeof t === 'number' && t > 0 ? ' · ' + iso(digits(t.toFixed(1)) + ' ث')
            : (elimMode ? '' : (isEn() ? ' · finished' : ' · خلص')));
        lines.push(iso(digits(rowNo)) + '. ' + nmOf(id) + suffix);
      });
      const still = rest.filter((r) => finishOrder.indexOf(r.id) < 0);
      if (!elimMode && still.length) {
        /* b865 (مينا): كارت الخسارة كان بيقول «المركز ١ من ٤» و«لسه بيسابقوا» في نفس الوقت —
           اللاعب مش عارف كسب ولا خسر. في الخسارة مفيش سطر «لسه بيسابقوا». */
        if (!dnf) lines.push(isEn() ? 'Still racing:' : 'لسه بيسابقوا:');
        /* b876 (مينا): في الخسارة الأرقام كانت بتبدأ من ٢ (لاعب متشال + finishOrder). بقى من ١. */
        /* b903 (مينا): الأرقام كانت بتترجع لـ١ في الخسارة (رقمين «1.» في نفس الجدول).
           بقى الترقيم متصل، واللاعب متعلّم عليه «(أنت)». */
        for (let i2 = 0; i2 < still.length; i2++) {
          rowNo++;
          const isMe = still[i2].id === 'me' || still[i2].id === 'you';
          /* b905 (مينا): اللي لسه بيسابق مكنش ليه وقت فالسطر يبان ناقص — بقى «لسه». */
          lines.push('&nbsp;&nbsp;' + iso(digits(rowNo)) + '. ' + nmOf(still[i2].id) + ' · ' + (isEn() ? 'still racing' : 'لسه') + (isMe ? (isEn() ? ' (you)' : ' (أنت)') : ''));
        }
      }
      if (newRecord) lines.push('<span style="color:#7ee0ff;font-weight:800">' + (isEn() ? 'New record!' : 'رقم جديد!') + '</span>');
      if (failReason && flags.reason !== 'elim') lines.push('<span style="color:#f0b45a">' + failReason + '</span>');
      /* b435 (المالك): العنوان «مفيش جايزة» + السبب + «ما خلّصتش السباق» = تلات جمل
         بيقولوا نفس الحاجة. الحالة بتتقال مرة واحدة، فالسطر الأخير بيتشال لما مفيش تعزية. */
      /* b623 (خطة كلود #1): تفصيل الجايزة — كل مكوّن في سطر، والمجموع، والرصيد بيعدّ
         من القديم للجديد في ٦٠٠ مللي. الأرقام كلها من اللي اتحسب فعلًا فوق. */
      const EGP = isEn() ? ' EGP' : ' ج.م';
      const rowHtml = (label, val, color) => '<div style="display:flex;justify-content:space-between;gap:10px;font-size:13px;line-height:1.5;color:#c9d6e2">'
        + '<span>' + label + '</span><b style="color:' + color + ';font-weight:800"><span class="nb" style="white-space:nowrap">'
        + (val >= 0 ? '+' : '-') + digits(Math.abs(val)) + '</span>' + EGP + '</b></div>';
      const rows = [];
      if (dnf) {
        if (prize > 0) rows.push(rowHtml(isEn() ? 'Consolation' : 'تعزية', prize, '#f0b45a'));
      } else if (!impossible) {
        if (placePart > 0) rows.push(rowHtml(isEn() ? ('Position ' + iso(digits(Math.min(myIdx + 1, 4)))) : ('المركز ' + iso(digits(Math.min(myIdx + 1, 4)))), placePart, '#9fd0ff'));
        if (speedPart > 0) rows.push(rowHtml(isEn() ? 'Speed bonus' : 'مكافأة السرعة', speedPart, '#9fd0ff'));
        if (pbPart > 0) rows.push(rowHtml(isEn() ? 'New record' : 'رقم قياسي', pbPart, '#7ee0ff'));
        if (perfPart > 0) rows.push(rowHtml(isEn() ? 'Perfect start' : 'بداية مثالية', perfPart, '#7ee0ff'));
      }
      let detail = '';
      if (rows.length) {
        detail = '<div style="margin-top:8px;padding-top:7px;border-top:1px solid rgba(140,200,255,.25)">'
          + rows.join('')
          + '<div style="display:flex;justify-content:space-between;gap:10px;font-size:14px;line-height:1.7;font-weight:800;color:#eaf2f5">'
          + '<span>' + (isEn() ? 'Total' : 'المجموع') + '</span><b style="color:#4ade80"><span class="nb" style="white-space:nowrap">+' + digits(prize) + '</span>' + EGP + '</b></div>'
          + '<div style="display:flex;justify-content:space-between;gap:10px;font-size:13px;line-height:1.6;color:#9fb4c9">'
          + '<span>' + (isEn() ? 'Wallet' : 'الرصيد') + '</span><b id="ct4wallet" style="color:#eaf2f5;font-weight:800">'
          + digits(walletBefore) + '</b></div></div>';
      }
      const tail = (!rows.length && prize > 0)
        ? '<span style="color:#4ade80;font-weight:800">+' + iso(digits(prize)) + EGP + '</span>'
        : '';
      sub.innerHTML = lines.join('<br>') + detail + (tail ? '<br>' + tail : '');
      /* الرصيد بيكتب من القديم للجديد في ٦٠٠ مللي */
      try {
        const walEl = document.getElementById('ct4wallet');
        if (walEl) {
          const from = walletBefore, to = jobs.money(), t0 = performance.now();
          const step = () => {
            const k = Math.min(1, (performance.now() - t0) / 600);
            const v = Math.round(from + (to - from) * k);
            try { walEl.textContent = digits(v); } catch (e) {}
            if (k < 1 && walEl.isConnected) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        }
      } catch (e) {}
    }
    /* b368: الشيب كان بيقول «سباق خلص · ٥٩.٩ ث» والـ«ث» بتنزل سطر لوحدها على الموبايل.
       بقى بصيغة الساعة (٠:٥٩.٩) — أقصر ومفيش كلمة معلّقة. */
    /* b407: كان سطر الـHUD بيفضل ظاهر تحت كارت النتيجة وبيدخل تحت الأزرار. الكارت
       بيقول الوقت والجايزة، فالسطر بيتشال لحد ما اللاعب يخرج من النتيجة. */
    if (hud.setJob) hud.setJob('');
    if (retry) retry.textContent = isEn() ? 'Race again' : 'العب تاني';
    if (leave) leave.textContent = elimOutCard ? (isEn() ? 'Continue' : 'كمّل') : (isEn() ? 'Back to driving' : 'ارجع للسواقة');
    if (elimOutCard) { if (retry) retry.hidden = true; if (menuBtn) menuBtn.hidden = true; }
    if (menuBtn) menuBtn.textContent = isEn() ? 'Main menu' : 'القائمة الرئيسية';
    if (actions) actions.hidden = false;
    /* b633: أفضل لفة في Time Trial بتتحفظ كـghost (نقط كل ١٠٠ مللي) */
    if (ttMode && !dnf && rec.length > 2 && (!ghostData || secs < (ghostData.t || 1e9))) {
      try { localStorage.setItem(saveKey(GHOST_KEY()), JSON.stringify({ t: +secs.toFixed(2), s: rec })); } catch (e) {}
    }
    return {seconds:secs,reward:prize,walletBefore,walletAfter:jobs.money(),best};
  }

  function update(dt) {
    if (state === 'idle') return;
    /* b633: تسجيل ١٠ هرتز في وضع Time Trial + تحريك العربية الشفافة */
    if (ttMode) {
      try {
        if (state === 'run') {
          recAcc += dt;
          if (recAcc >= 0.1) {
            recAcc = 0;
            const tp = taxi.body.translation();
            rec.push([+elapsed.toFixed(2), +tp.x.toFixed(1), +tp.z.toFixed(1), +((taxi.root && taxi.root.rotation) ? taxi.root.rotation.y : 0).toFixed(2)]);
            if (rec.length > 4000) rec.shift();
          }
        }
        if (ghostMesh && ghostData && ghostData.s && ghostData.s.length > 1 && (state === 'run' || state === 'count')) {
          const sArr = ghostData.s, t = state === 'count' ? 0 : elapsed;
          while (ghostIdx < sArr.length - 2 && sArr[ghostIdx + 1][0] < t) ghostIdx++;
          while (ghostIdx > 0 && sArr[ghostIdx][0] > t) ghostIdx--;
          const a = sArr[ghostIdx], b2 = sArr[Math.min(ghostIdx + 1, sArr.length - 1)];
          const span = Math.max(0.001, b2[0] - a[0]);
          const k = Math.max(0, Math.min(1, (t - a[0]) / span));
          ghostMesh.position.set(a[1] + (b2[1] - a[1]) * k, 0.62, a[2] + (b2[2] - a[2]) * k);
          ghostMesh.rotation.y = a[3] + (b2[3] - a[3]) * k;
        }
      } catch (e) {}
    }
    /* b356: أي بوابة الكاميرا بتعدّي جنبها أو تحتها بتخفي شفافيتها — الإطار الشفاف
       وهو قريب من العدسة كان بيلوّن نص الشاشة أزرق لحظة العبور. */
    const camP = scene.activeCamera ? scene.activeCamera.position : null;
    if (camP) {
      for (let i = 0; i < gates.length; i++) {
        const gm = gates[i].mat;
        if (!gm) continue;
        const d = Math.hypot(camP.x - gates[i].x, camP.z - gates[i].z);
        const na = d >= 8 ? 0.85 : Math.max(0.08, 0.85 * (d / 8));
        if (Math.abs((gm.alpha || 0) - na) > 0.01) gm.alpha = na;   // b370: ٨ كتابات/فريم ← عند التغيّر بس
      }
    }
    if (state === 'count') {
      cd -= dt;
      countdownText();
      /* GO عند ٣٫٠ ث من بداية العد (cd = ١٫٢) — مش عند ٣٫٠ في قيمة cd */
      if (cd <= GO_CD && state === 'count') {
        state = 'run'; t0 = now(); elapsed = 0; lastTick = now(); if (box) box.hidden = false;
        try { if (opts && opts.onRaceGo) opts.onRaceGo(); } catch (e) {}   // b907: الشرح بعد العدّاد
        if (paxMode) paxLastDamage = currentDamage();
        try { bumpRaces(); } catch (e) {}
        syncAttempts();
        goShownAt = now();
        try { opts.audio && opts.audio.chime && opts.audio.chime('win'); } catch (e) {}
        const tPressed = tPress;
        try { window.__ct4GoLog = { tPressed, heldSince, cdAtGo: +cd.toFixed(2) }; } catch (e) {}
        if (tPressed >= GO_AT - CNT.perfectWindow && tPressed <= GO_AT) {
          perfectStart = true;
          try { opts.turboAdd && opts.turboAdd(RACE_CFG.turbo.perfectStartBonus); } catch (e) {}
          try { hud.toast && hud.toast(isEn() ? 'Rocket start!' : 'بداية صاروخ!', 1200, 'success', 'raceperf'); } catch (e) {}
        } else if (heldSince >= 0 && heldSince <= CNT.bogUntil) {
          bogLeft = CNT.bogSec;
          try { hud.toast && hud.toast(isEn() ? 'Early start!' : 'بدأت بدري!', 1600, 'warn', 'racebog'); } catch (e) {}
        }
        tPress = -1; heldSince = -1;
      }
      return;
    }
    if (state !== 'run') return;
    /* ٨٫٢: الفشل — timeout عند par×2، وتخلّف بعد أول خصم بـ٢٥ ث */
    if (paxMode) samplePaxDamage();
    /* b903 (الإدارة): سقف الوقت اتشال — اللاعب يكمّل لآخر بوابة. اللي بيتزنق عنده
       زرار «اطلع من السباق» بعد ٤٥ ث وقوف. */
    // (time limit removed in b903)
    /* b860 (مينا): اللاعب اللي بيتوه كان بيفضل في السباق للأبد (٣٠ ثانية واقف والسباق run).
       لو ٦٠ ثانية عدّت من غير بوابة → خسارة برسالة واضحة ورجوع للنتيجة. */
    /* b861 (المالك): الخسارة على **عدم التقدّم** مش على الوقت. لو المسافة للبوابة الجاية
       بتنقص يبقى اللاعب شغال حتى لو عدّى ٦٠ ثانية. + سقف كلي ٥ دقايق. */
    try {
      const gq = gates[idx];
      if (gq) {
        const dd = Math.hypot(gq.x - taxi.root.position.x, gq.z - taxi.root.position.z);
        if (!(gateDistRef < Infinity) || dd < gateDistRef - 2) { gateDistRef = dd; noProgAt = elapsed; }
      }
    } catch (e) {}
    /* b900 (الإدارة): كان بيقفل السباق لو مفيش بوابة اتعدت ٦٠ ث. اتشال — اللاعب يكمّل،
       ولو واقف ٤٥ ث بيطلع له زرار «إنهاء السباق» بدل القفل الأوتوماتيكي. */
    // (no-gate auto-fail removed in b900)
    // b903: السقف الصلب ٥ دقايق اتشال كمان — مفيش قطع أوتوماتيكي.
    /* b900 (الإدارة/مينا): كان بيقطع اللاعب لما الطليعة تخلص +٧٫٥ ث — فمينا كانت ماشية صح
       ناحية البوابة ٨ والوقت قفل قبلها. **السباق ما يقفلش خلاص**: اللاعب يكمّل لآخر بوابة،
       والترتيب بيتحسب بالوقت في الآخر. (البديل: زرار «إنهاء السباق» لو وقف ٤٥ ث.) */
    if (bogLeft > 0) bogLeft = Math.max(0, bogLeft - dt);
    if (goShownAt && now() - goShownAt > 700) { lamps(-1); if (box) box.hidden = true; goShownAt = 0; }
    /* b416: كان السباق بيفضل مفتوح للأبد لو اللاعب وقف مكانه — الخصوم بيخلصوا واللاعب
       بيقعد ينتظر نتيجة مفيش. دلوقتي أول ما الخصوم كلهم يخلصوا، السباق يقفل بخسارة
       وبنفس معادلة الجايزة بتاعة المركز اللي هو فيه. */
    if (!paxMode && !elimMode && ai.length && CUM.len) {
      /* b524 (مراجعة كلود، باج ١): كان بيقارن بطول **لفة واحدة** بينما الخصوم
         بيسجّلوا الخلاص عند laps×الطول — فالسباق كان بيقفل «خسارة» واللاعب لسه
         بيلعب اللفّة التانية. المقارنة بقت بإجمالي السباق. */
      const goalLen = Math.max(1, laps) * CUM.len;
      let allDone = true;
      for (const a of ai) { if ((a.total || 0) < goalLen) { allDone = false; break; } }
      /* المركز وقت الإغلاق = عدد الخصوم اللي خلّصوا + ١ — مش من finishOrder لأن
         آخر خصم ممكن يكون عدّى الخط في نفس الفريم قبل ما يتسجل. */
      /* b904 (الإدارة): **خلوص كل الخصوم مش سبب لإنهاء جولة اللاعب**. السباق بيخلص
         في حالتين بس: اللاعب يعدّي آخر بوابة، أو يدوس «اطلع من السباق». أوقات الخصوم
         بتتسجل للترتيب بس، واللاعب البطيء بياخد مركزه في الآخر بعد ما يكمّل لفته. */
      if (allDone) {
        ai.map((a, i) => ({ id: 'ai' + i, total: a.total || 0 }))
          .sort((x, y) => y.total - x.total)
          .forEach((r) => { if (r.total >= goalLen && finishOrder.indexOf(r.id) < 0) finishOrder.push(r.id); });
        rivalsAllDone = true;
      }
    }
    const p = taxi.root.position;
    const g = gates[idx];
    /* b351: البوابة كانت بتتحسب بمسافة ٧م من مركزها ونصف قطرها ٣م — يعني ٤م سماحية:
       اللاعب يعدّيها من الحارة المقابلة أو يلفّ قدامها وتتحسب. بقى **اختبار عبور حقيقي**:
       الانزياح الجانبي أقل من نصف القطر + المسافة الطولية بتغيّر إشارتها (من سالب لموجب). */
    const perpX = g.dz, perpZ = -g.dx;
    const along = (p.x - g.x) * g.dx + (p.z - g.z) * g.dz;
    const lateral = Math.abs((p.x - g.x) * perpX + (p.z - g.z) * perpZ);
    /* b366: الشرط كان `lateral < 3.0` = ممر ٦ م في طريق ٢٠-٢٤ م، واللاعب بيعدّي من أي حارة.
       بقى عرض الإطار نفسه (نصف عرضه لكل ناحية) — البوابة المنطقية = البوابة اللي شايفها. */
    const gateHalfW = g.halfW || 9;
    /* b886 (مينا): العبور كان **باتجاه واحد** — من سالب لموجب بس. لو البوابة اتجاهها
       معاكس لطريقة وصول اللاعب، العربية تعدّيها من جوّه والعدّاد مايتحركش (شافت ده على
       البوابة ٢: dist 1م والـgatesCrossed فضل ١). بقى العبور **في الاتجاهين**. */
    const planeCrossed = lastAlong !== null && ((lastAlong < 0 && along >= 0) || (lastAlong > 0 && along <= 0));
    /* b886: ونطاق أمان مستقل عن الاتجاه — أي مسافة أقل من ٠٫٩×عرض الإطار تتحسب،
       مهما كان اتجاه الوصول (الطلب: نطاق مش مستوى). */
    const dGate = Math.hypot(p.x - g.x, p.z - g.z);
    const inRadius = dGate < gateHalfW * 0.9;
    /* b875 (مينا): نصف قطر التفعيل كان ٩ م (halfW) — بوابة على شارع موازي ما بتتفعّلش.
       التفعيل بقى ١٫٦× العرض (≈١٤ م) عشان اللاعب اللي عدّى جنبها يتحسب. */
    let crossed = (planeCrossed && lateral < gateHalfW * 1.6) || inRadius;
    /* شبكة أمان: عدّى مستوى البوابة برّه الإطار؟ ما تعلّقش السباق للأبد — بتتحسب بعد ٣ ث. */
    /* b374: الشبكة كانت بتحسب أي عدّية لمستوى البوابة على أي بُعد — يعني تقطع من شوارع
       داخلية وتاخد البوابات من ٢٠٠م. بقت تشتغل بس لو اللاعب لسه قريب من الإطار (٣×نصف عرضه). */
    if (planeCrossed && !crossed && lateral < gateHalfW * 3) {
      const nn = now();
      if (!missedAt) missedAt = nn;
      else if (nn - missedAt > 3000) { crossed = true; missedAt = 0; }
    } else if (along < 0 || lateral >= gateHalfW * 3) missedAt = 0;
    lastAlong = along;
    if (crossed) {
      missedAt = 0;
      gatesCrossed++;
      lastGateAt = elapsed;
      gateDistRef = Infinity; noProgAt = elapsed;
      idx++;
      if (rushMode) rushT = Math.min(RUSH_CAP, rushT + RUSH_ADD);   // b708: +١٧ ث لكل بوابة
      resetGateTracker();
      if (idx >= gates.length) {
        idx = 0;
        if (lap >= laps && !driftMode && !elimMode) { finish(elapsed); return; }
        if (!elimMode || lap < laps) { lap++; myLap = lap; }
      }
      highlight();
    }
    /* b766: سطر الإقصاء بيتحدّث مع كل طلعة — كان بيفضل على رقم البداية. */
    if (elimMode && state === 'run' && sub) {
      sub.textContent = isEn()
        ? `Elimination · lap ${digits(Math.min(lap, laps))}/${digits(laps)} · last one is out · ${digits(ai.filter((a) => !a.out).length + 1)} left`
        : `إقصاء · لفّة ${digits(Math.min(lap, laps))}/${digits(laps)} · آخر واحد بيطلع · فاضل ${digits(ai.filter((a) => !a.out).length + 1)}`;
    }
    /* b762: تحدي الدريفت — نقط من زاوية الانزلاق × السرعة، والوقت بيخلص = النتيجة. */
    if (driftMode && state === 'run') {
      const spD = Math.abs(taxi && typeof taxi.speed === 'number' ? taxi.speed : 0);
      const angD = Math.abs((taxi && taxi.driftAngle) || 0);
      if (taxi && taxi.driftActive && spD > 6 && angD > 0.15) driftScore += angD * 57.3 * spD * dt * DRIFT_K;
      driftT -= dt;
      if (sub) sub.textContent = isEn()
        ? `Drift Challenge · ${digits(Math.round(driftScore))} pts · ⏱ ${Math.max(0, driftT).toFixed(1)}s`
        : `تحدي الدريفت · ${digits(Math.round(driftScore))} نقطة · ⏱ ${Math.max(0, driftT).toFixed(1)} ث`;
      if (driftT <= 0) { driftT = 0; finish(elapsed); return; }
    }
    /* b708: Checkpoint Rush — الوقت بيخلص = السباق خلص. */
    if (rushMode && state === 'run') {
      rushT -= dt;
      if (rushT <= 0) { rushT = 0; try { if (hud && hud.toast) hud.toast(isEn() ? 'Time up — Checkpoint Rush failed' : 'خلص الوقت — Checkpoint Rush خلص', 4200, 'warn', 'rush'); } catch (e) {} fail('rush'); return; }
    }
    /* b432 (مينا): العدّاد كان بياخد الوقت الحقيقي (rawDt) والخصوم بيمشوا بـdt المتقصّص —
       فسباق ١٠٫٥ فريم/ث كان بيطلع ١٢٤ ث و٢٫٨ فريم/ث ١٦٣ ث لنفس الحلبة. الاتنين بقوا على
       نفس ساعة المحاكاة: العربية بتتحرك بـdt، فالخصوم والعدّاد لازم ياخدوا نفس الـdt. */
    const _now = now();
    if (!lastTick) lastTick = _now;
    lastTick = _now;
    elapsed += dt;
    /* b435 (خطة ٨٫٢): cummax — الرجوع لورا جوه نفس البوابة كان بيقلّل تقدّم اللاعب
       فمركزه يهتز وهو واقف. أقصى مسافة وصلها هي اللي بتحسب. */
    const guide = guideToGate();
    if (elimMode && guide) {
      const full = gatesCrossed >= gates.length * laps;
      const confirmed = Math.floor(gatesCrossed / gates.length) * CUM.len + (idx > 0 ? gates[idx - 1].lapDistance : 0);
      myTotal = full ? laps * CUM.len : guide.offRoute ? Math.max(confirmed, myTotal) : (myLap - 1) * CUM.len + Math.max(0, guide.progress);
    } else { const p = playerTotal(); if (p > myTotal) myTotal = p; }
    calibratePace();
    aiStep(dt);
    resolveElimination();
    if (state !== 'run') return;
    paintPos(dt, guide);
    if (hud.setJob) {
      const d = Math.round(guide?.near || 0), n = idx + 1;
      hud.setJob(isEn() ? `Gate ${n}/${gates.length} · ${d} m` : `البوابة ${n}/${gates.length} · ${d} م`);
    }
  }

  /* b422: نص العدّاد اللي قايمة الوقفة بتقراه عند كل رسم. */
  function attemptsLabel() {
    const used = racesToday();
    if (used >= raceCap()) return isEn() ? ' · attempts used up' : ' · المحاولات خلصت';
    return (isEn() ? ' · attempt ' : ' · محاولة ') + digits(used + 1) + '/' + digits(raceCap());
  }
  syncAttempts();   // b422: العدّاد يبان من أول فتحة، مش بعد أول سباق
  /* b679: نقاط الحلبة والبوابات للعرض على الميني-ماب (قراءة بس) */
  const circuitForMap = () => {
    try {
      if (!CIRCUIT || !CIRCUIT.pts) return null;
      return { state, activeGate: idx, pts: CIRCUIT.pts.map((p) => ({ x: p.x, z: p.z })), gates: gates.map((q) => ({ x: q.x, z: q.z })) };
    } catch (e) { return null; }
  };
  return {start,stop,update,state:()=>state,circuitForMap,guideToGate,trackId:()=>ACTIVE_TRACK.id,seed:()=>TRACK_SEED,tracks:()=>TRACKS.map((t)=>({id:t.id,ar:t.ar,en:t.en})),setTrack:(id)=>{try{if(TRACKS.some((t)=>t.id===id)){localStorage.setItem(TRACK_STORE,id);return {ok:true,id,reload:true};}}catch(e){}return {ok:false};},trackLen:()=>CUM.len||0,startTT:(nLaps)=>start(nLaps||1,'tt'),ttMode:()=>ttMode,ghostTime:()=>{try{const r=localStorage.getItem(saveKey(GHOST_KEY()));return r?JSON.parse(r).t:null;}catch(e){return null;}},recLen:()=>rec.length,bestFor:(id)=>{try{const v=localStorage.getItem(saveKey(BEST_KEY+'.'+id));if(v===null)return null;const n=Number(v);return Number.isFinite(n)&&n>=0?n:null;}catch(e){return null;}},seedCheck:()=>TRACKS.map((t)=>{try{const b=buildTrackFromStreets(STREETS,t.seed);return {id:t.id,seed:t.seed,ok:!!(b&&b.ok),len:b&&b.length||0,gates:b&&b.gates?b.gates.length:0};}catch(e){return {id:t.id,seed:t.seed,ok:false,err:String(e&&e.message)}}}),best:()=>best??0,barrierCount:()=> (barriers ? barriers.count : 0), minClearance: () => trackMinClear, minKerb: () => trackMinKerb, gateMoves: () => gateMoves, gateClear: () => gates.map((g, i) => ({ gate: i + 1, x: +g.x.toFixed(1), z: +g.z.toFixed(1) })), syncAttemptsForQA: () => syncAttempts(), attemptsLabel, noteReset, nudgeOffRival, rivalsForQA: () => ai.map((a, i) => ({ i, x: +(a.body ? a.body.position.x : 0).toFixed(1), z: +(a.body ? a.body.position.z : 0).toFixed(1), speed: +(a.speed || 0).toFixed(1), total: +(a.total || 0).toFixed(1), out: !!a.out, finished: !!a.finished })), inputScale, noteInput, failForQA: (why) => fail(why), breakdown: () => fail('wrecked'),   // b882: ١٠٠٪ ضرر = العربية بتقف والجولة تخلص perfectStartForQA: () => perfectStart, setCdForQA: (v) => { cd = Math.max(0.01, +v || 0); return cd; }, pressForQA: () => ({ tPress, heldSince, cd: +cd.toFixed(2), state, perfectStart, bogLeft: +bogLeft.toFixed(2) }),
    /* b358: وقت الوقفة كان بيتحسب في العدّاد. `update` مش بيتنادى واللعبة واقفة،
       فأول فريم بعد القائمة الفرق بينه وبين lastTick = مدة الوقفة كلها، والسقف
       ١ث بيقصّه على ثانية كاملة تتضاف للوقت والنتيجة. بنصفّر المرجع كل فريم واقف. */
    syncClock: () => { lastTick = now(); },   // b383: الساعة الموحّدة بتوقف نفسها، الدالة باقية للتوافق
    /* QA: ترتيب حي + إمكانية تحريك خصم على المسار لاختبار قاعدة الترتيب */
    standingsForQA: () => standings().map((r, i) => ({ pos: i + 1, id: r.id, total: Math.round(r.total * 10) / 10, speed: r.speed || null, you: !!r.you })),
    cumLenForQA: () => Math.round(CUM.len * 10) / 10,
    lapsNowForQA: () => laps,
    setAIForQA: (i, o) => { const a = ai[i]; if (!a) return null; if (o && typeof o.total === 'number') a.total = o.total; if (o && typeof o.speed === 'number') { a.speed = o.speed; a.speedTarget = o.speed; } if (o && typeof o.lane === 'number') { a.lane = o.lane; placeAI(a); } return { total: a.total, speed: a.speed }; },
    playerTotalForQA: () => Math.round(myTotal * 10) / 10,
    /* b435: فحص الترتيب (cadence + debounce) ولقطة الموضع وعدّاد إعادة المحاولة */
    posForQA: () => ({ shown: posShown, cand: posCand, candFor: +posCandFor.toFixed(2), tick: +posTick.toFixed(2), text: posEl ? posEl.textContent : null }),
    snapForQA: () => (preSnap ? { x: +preSnap.x.toFixed(2), z: +preSnap.z.toFixed(2) } : null),
    resetCountForQA: () => ({ manual: manualResets, auto: autoResets }),
    /* b666: مواقع الخصوم في العالم — قراءة بس، للفحص والتحقق من التصادم. */
    /* b707: للقياس بس — بيحط مسافة خصم ورا/قُدّام اللاعب عشان يتقاس منطق الدفاع */
    qaForceGap: (i, gap) => { const a = ai[i]; if (!a) return null; a.total = (myTotal || 0) - gap; a.finished = false; return { i, total: Math.round(a.total * 10) / 10, myTotal: Math.round((myTotal || 0) * 10) / 10 }; },
    /* b709 (خطة كلود #٩): سليبستريم — خصم على بعد أقل من ١٢م قُدّامك وفي نفس الخط (±٣م). */
    slipstream: () => {
      if (state !== 'run' || !taxi || !taxi.root || ttMode || rushMode) return false;
      try {
        /* b713: موضع الجسم مش الـroot — الـroot بيتأخر فريم عن الفيزيا، فالسليبستريم
           ما كانش بيتفعّل في نفس اللحظة اللي بنقيس فيها. */
        let p = taxi.root.position;
        try { const bt = taxi.body.translation(); p = { x: bt.x, z: bt.z }; } catch (e) {}
        /* b710: الاتجاه من سرعة العربية الفعلية — `root.forward` في Babylon ممكن يطلع عكس
           اتجاه السواقة، فالسليبستريم ما كانش بيتفعّل. */
        let fx = taxi.root.forward.x, fz = taxi.root.forward.z;
        try { const v = taxi.body.linvel(); const vn = Math.hypot(v.x, v.z); if (vn > 1) { fx = v.x / vn; fz = v.z / vn; } } catch (e) {}
        const f = { x: fx, z: fz };
        for (let i = 0; i < ai.length; i++) {
          const a = ai[i]; if (!a.body || a.finished) continue;
          const dx = a.body.position.x - p.x, dz = a.body.position.z - p.z;
          const d = Math.hypot(dx, dz);
          if (d < 1 || d > 12) continue;
          const ahead = dx * f.x + dz * f.z;
          if (ahead < 0.7 * d) continue;                  // لازم يكون قُدّامك
          const lateral = Math.abs(dx * f.z - dz * f.x);
          if (lateral < 4.5) return true;   // b711: ٣م كانت أضيق من خطوط الخصوم (±2.2)
        }
      } catch (e) {}
      return false;
    },
    slipDebug: () => {
      const out = { state, ttMode, rushMode, haveTaxi: !!(taxi && taxi.root), rivals: [] };
      try {
        const p = taxi.root.position;
        let fx = taxi.root.forward.x, fz = taxi.root.forward.z;
        const v = taxi.body.linvel(); const vn = Math.hypot(v.x, v.z); if (vn > 1) { fx = v.x / vn; fz = v.z / vn; }
        out.fwd = [+fx.toFixed(2), +fz.toFixed(2)];
        for (let i = 0; i < ai.length; i++) {
          const a = ai[i]; if (!a.body) continue;
          const dx = a.body.position.x - p.x, dz = a.body.position.z - p.z;
          const d = Math.hypot(dx, dz);
          out.rivals.push({ i, d: +d.toFixed(1), ahead: +(dx * fx + dz * fz).toFixed(1), lateral: +Math.abs(dx * fz - dz * fx).toFixed(1), finished: !!a.finished });
        }
      } catch (e) { out.err = String(e); }
      return out;
    },
    startCup,
    cupState,
    startRush: (lapsN) => start(lapsN || 1, 'rush', true),
    paxMode: () => paxMode,
    paxResult: () => paxResult ? { ...paxResult } : null,
    elimMode: () => elimMode,
    elimOut: () => elimOut.slice(),
    elimHistory: () => elimHistory.map((entry) => ({ ...entry })),
    elimOrder: () => elimFinal?.slice() || null,
    rivalHits: () => rivalHits,
    pace: () => ({ ref: +paceRef.toFixed(2), done: paceDone, speeds: ai.map((a) => +(a.speed || 0).toFixed(2)), target: ai.map((a) => +(a.speedTarget || 0).toFixed(2)), base: ai.map((a) => +(a.baseSpeed || 0).toFixed(2)), cap: RIVAL_MAX, slowUntil: ai.map((a) => +(a.slowUntil || 0).toFixed(1)) }),
    driftLeft: () => (driftMode ? +driftT.toFixed(1) : null),
    setDriftLeftForQA: (v) => { if (driftMode) driftT = Math.max(0.1, +v || 0.1); return driftT; },
    driftScore: () => (driftMode ? Math.round(driftScore) : null),
    driftMode: () => driftMode,
    rushLeft: () => (rushMode ? +rushT.toFixed(1) : null),
    rushMode: () => rushMode,
    nextRaceInMs,
    nextRaceLabel,
    rivals: () => ai.map((a, i) => ({ i, lane: a.lane == null ? null : Math.round(a.lane * 100) / 100, defending: !!a.defending, nextErrAt: a.nextErrAt == null ? null : Math.round(a.nextErrAt), errUntil: a.errUntil == null ? null : Math.round(a.errUntil * 10) / 10, x: a.body ? Math.round(a.body.position.x * 10) / 10 : null, z: a.body ? Math.round(a.body.position.z * 10) / 10 : null, total: Math.round(a.total * 10) / 10, speed: a.speed, finished: !!a.finished, hasBody: !!a.rb })),
    gatesForQA: () => gates.map((g, i) => ({ i, x: Math.round(g.x * 10) / 10, z: Math.round(g.z * 10) / 10, dx: +g.dx.toFixed(3), dz: +g.dz.toFixed(3) })),
    nextGate: () => (gates[idx] ? { x: gates[idx].x, z: gates[idx].z } : null),
    infoForQA: () => ({
      state, laps, lap: myLap, gate: state === 'done' && gatesCrossed === gates.length * laps ? gates.length : idx + 1, gates: gates.length, gatesCrossed,
      countdown: state === 'count' ? +Math.max(0, cd).toFixed(2) : 0,
      elapsed: state === 'run' ? +elapsed.toFixed(1) : state === 'done' ? +finishedSeconds.toFixed(1) : 0,
      arrowDeg, distanceToGate: gates[idx] ? Math.round(Math.hypot(gates[idx].x - taxi.root.position.x, gates[idx].z - taxi.root.position.z)) : null,
      position: elimMode && elimFinal ? elimFinal.indexOf('me') + 1 : standings().findIndex((x) => x.you) + 1,
      racers: elimMode ? standings().length : ai.length + 1
    }),
    idxForQA: () => idx,
    myTotalForQA: () => +myTotal.toFixed(1),
    lapForQA: () => myLap,
    finishForQA:finish,
    snapshot:()=>({active:state==='count'||state==='run',lap:state==='idle'?null:lap,
      gate:state==='idle'||state==='done'?null:idx+1,elapsed:state==='run'?elapsed:state==='done'?finishedSeconds:0})};
}
