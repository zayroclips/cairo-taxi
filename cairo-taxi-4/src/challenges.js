import { saveKey } from './qa-mode.js';
import { now } from './clock.js';
// التحديات: بوابات بعدّاد / بدون خدش / دريفت (من 3.1.0: modules/challenges.js)
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { STREETS,SQUARE } from './city.js';
import { getLang, isEn, t } from './i18n.js';

const KEY = 'cairo-taxi4.chal.v1';

export const CHALLENGES = [
  { id: 'trial-corniche', kind: 'trial', name: 'تحدي الكورنيش', icon: '⏱', gates: 3, target: 95, prize: 60, desc: '3 بوابات ورا بعض. كل ثانية بتفرق.' },
  { id: 'trial-downtown', kind: 'trial', name: 'وسط البلد في نص الليل', icon: '⏱', gates: 4, target: 130, prize: 90, desc: '4 بوابات في شوارع وسط البلد.' },
  { id: 'nodamage-zamalek', kind: 'nodamage', name: 'بدون خدش', icon: '🛡', target: 400, prize: 80, desc: 'وصّل من غير ولا خبطة.' },
  { id: 'drift-night', kind: 'drift', night: true, name: 'دريفت الليل', icon: '↯', duration: 60, target: 1200, prize: 70, desc: 'دقيقة كاملة اجمع فيها أعلى سكور دريفت.' },
  { id: 'drift-market', kind: 'drift', name: 'دريفت السوق', icon: '↯', duration: 45, target: 900, prize: 80, desc: '45 ثانية في الزحمة.' },
  { id: 'trial-long', kind: 'trial', name: 'لفّة المعادي', icon: '⏱', gates: 5, target: 160, prize: 110, desc: '5 بوابات على أطول شارع.' }
];

const readRec = () => { try { return JSON.parse(localStorage.getItem(saveKey(KEY)) || '{}') || {}; } catch (e) { return {}; } };
// الجايزة بتتقبض مرة واحدة لكل تحدي — العلامة دي بتتعاش في نفس مساحة الحفظ (ct4.qa في وضع الفحص)
const PAID = KEY + '.paid';
const readPaid = () => { try { return JSON.parse(localStorage.getItem(saveKey(PAID)) || '{}') || {}; } catch (e) { return {}; } };
const writePaid = (v) => { try { localStorage.setItem(saveKey(PAID), JSON.stringify(v)); } catch (e) {} };
const writeRec = (v) => { try { localStorage.setItem(saveKey(KEY), JSON.stringify(v)); } catch (e) {} };
/* b386 (B3): ميداليات — ٣ حدود لكل تحدي، كل واحدة بتتقبض مرة واحدة في عمر الحفظ.
   برونز = هدف التحدي الحالي · فضة +٢٥٪ · دهب +٥٠٪ (والزمن بالعكس). */
const MEDALS = KEY + '.medals';
const readMedals = () => { try { return JSON.parse(localStorage.getItem(saveKey(MEDALS)) || '{}') || {}; } catch (e) { return {}; } };
const writeMedals = (v) => { try { localStorage.setItem(saveKey(MEDALS), JSON.stringify(v)); } catch (e) {} };
/* b390: الحصة **تراكمية لحد ١٠٠٪** من جايزة التحدي — برونز ٥٠٪ + فضة ٢٥٪ + دهب ٢٥٪.
   قبل كده كانت ٥٠/٧٥/١٠٠ منفصلة، فاللي بياخد الدهب على طول كان بيقبض ٢.٢٥× الجايزة. */
const TIER_SHARE = { bronze: 0.5, silver: 0.25, gold: 0.25 };
const TIER_ORDER = ['bronze', 'silver', 'gold'];
/* b394: عتبات **ثابتة** لتحديات الوقت، مبنية على المسار المقاس وسرعة مرجعية:
   الكورنيش ٢٨٣م → ٢٠/٢٨/٣٨ ث (٥١/٣٦/٢٧ كم/س) · وسط البلد ٣٦١م → ٢٦/٣٦/٤٩ ·
   لفّة المعادي ٥٩٨م → ٤٣/٥٨/٧٩. العتبة القديمة كانت ٦٠٪ من حد الفشل، فالدهب كان
   بيمتد لـ٦٠ ث وكل من خلّص ياخده. */
const TRIAL_TIERS = {
  'trial-corniche': { gold: 20, silver: 28, bronze: 38 },
  'trial-downtown': { gold: 26, silver: 36, bronze: 49 },
  'trial-long': { gold: 43, silver: 58, bronze: 79 }
};
function tiersFor(c) {
  if (c.kind === 'trial') return TRIAL_TIERS[c.id] || { bronze: c.target, silver: Math.round(c.target * 0.8), gold: Math.round(c.target * 0.6) };
  return { bronze: c.target, silver: Math.round(c.target * 1.25), gold: Math.round(c.target * 1.5) };
}
function tierOf(c, value) {
  const lim = tiersFor(c);
  const better = c.kind === 'trial' ? (v, l) => v <= l : (v, l) => v >= l;
  if (better(value, lim.gold)) return 'gold';
  if (better(value, lim.silver)) return 'silver';
  if (better(value, lim.bronze)) return 'bronze';
  return null;
}
const TIER_NAME = { bronze: 'برونز', silver: 'فضة', gold: 'ذهب' };
const TIER_NAME_EN = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };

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

export function createChallenges(scene, taxi, hud, jobs, opts) {
  const box = document.getElementById('chals');
  const list = box && box.querySelector('.clist');
  let meshes = [], gates = [], st = { id: null, kind: null, idx: 0, elapsed: 0, score: 0, damage: 0, lastSpeed: 0 };
  let rec = readRec();
  /* b373: عدّاد التحدي كان بيجمع `dt` المتقصّص (سقف ٠.٢٥ث)، فالتحدي الموقوت كان بيدّي
     اللاعب وقت حقيقي أكتر من الهدف على أي جهاز بطيء. بقى من فرق performance.now()
     بين فريمين، والوقفة بتصفّر المرجع. */
  let lastTick = 0;
  /* b377: التحدي كان من غير أي إشارة للبوابة الجاية — اللاعب بيسوق ٧٠ ثانية ومش عارف
     رايح فين (مينا). بقى فيه نفس سهم السباق + مسافة بالأمتار للبوابة الجاية. */
  let arrowEl = null, distEl = null;
  function ensureHud() {
    if (arrowEl) return;
    arrowEl = document.createElement('div');
    arrowEl.id = 'chArrow';
    arrowEl.style.cssText = 'position:fixed;top:96px;left:50%;transform:translateX(-50%) translateX(-64px);z-index:23;' +
      'width:44px;height:44px;border-radius:50%;background:rgba(8,14,22,.78);border:1px solid rgba(255,170,60,.5);' +
      'display:none;place-items:center;color:#ffb347;font:800 20px Cairo,system-ui';
    arrowEl.textContent = '▲';
    distEl = document.createElement('div');
    distEl.id = 'chDist';
    distEl.style.cssText = 'position:fixed;top:96px;left:50%;transform:translateX(-50%) translateX(64px);z-index:23;' +
      'background:rgba(8,14,22,.78);border:1px solid rgba(255,170,60,.5);border-radius:11px;' +
      'padding:3px 12px;font:800 15px Cairo,system-ui;color:#ffd9a8;direction:ltr;display:none';
    document.body.appendChild(arrowEl);
    document.body.appendChild(distEl);
  }
  function hideHud() { if (arrowEl) arrowEl.style.display = 'none'; if (distEl) distEl.style.display = 'none'; }
  let resEl = null, resTimer = 0;
  let lastResult = null;   // b401: نتيجة آخر تحدي خلص فعلًا — مصدر `outcome` في التشخيص
  /* b449 (مينا/المالك): البانر «موجود ومش باين». عشان كده بقى عنصر مستقل في <body>:
     بيتعمل مرة واحدة، عمره ما بيتبني ولا بيتمسح، z-index 9999، والظهور بـopacity.
     مفيش أي علاقة بينه وبين شريط الحالة (#job) أو أي حاوية بتتبني كل فريم. */
  function ensureResEl() {
    if (resEl || typeof document === 'undefined' || !document.body) return resEl;
    resEl = document.createElement('div');
    resEl.id = 'chResult';
    resEl.setAttribute('role', 'status');
    resEl.style.cssText = 'position:fixed;left:50%;top:26%;transform:translate(-50%,-50%);z-index:9999;' +
      'max-width:300px;width:calc(100% - 56px);padding:12px 14px;border-radius:14px;text-align:center;' +
      'font:800 14.5px Cairo,system-ui;line-height:1.5;box-shadow:0 10px 30px rgba(0,0,0,.45);' +
      'pointer-events:none;opacity:0;transition:opacity .18s;direction:inherit';
    document.body.appendChild(resEl);
    return resEl;
  }
  function showResultBanner(text, ok) {
    const el = ensureResEl();
    if (!el) return;
    el.style.display = 'block';   // b450: start() بيحط display:none — لازم البانر يرجّع نفسه
    el.innerHTML = text;
    el.style.background = ok ? '#0d2418' : '#2a0d0f';
    el.style.border = '1px solid ' + (ok ? '#2ECC71' : '#E5484D');
    el.style.color = ok ? '#a8f0c6' : '#ffc2c4';
    el.style.opacity = '1';
    clearTimeout(resTimer);
    resTimer = setTimeout(() => { if (el) el.style.opacity = '0'; }, 6000);
    /* ok هنا = التحدي نجح ولا فشل، مش ان البانر اتعرض. اللوج بقى بيقول الاتنين. */
    try { console.info('[CHRES] banner=shown result=' + (ok ? 'win' : 'lose') + ' at=' + Math.round(performance.now())); } catch (e) {}
  }
  /* العنصر بيتعمل من أول تحميل — مش أول ما تيجي نتيجة */
  try { ensureResEl(); } catch (e) {}

  function paintArrow() {
    const g = gates[st.idx];
    if (!g || !taxi || !taxi.root) { hideHud(); return; }
    ensureHud();
    const p = taxi.root.position;
    const tx = g.x - p.x, tz = g.z - p.z;
    const f = taxi.root.forward;
    const fx = f ? f.x : 0, fz = f ? f.z : 1;
    const deg = Math.round(Math.atan2(fz * tx - fx * tz, fx * tx + fz * tz) * 180 / Math.PI);
    const m = Math.round(Math.hypot(tx, tz));
    /* b379: الوحدة كانت عربي دايمًا؛ والـdisplay كان بيتكتب كل فريم — التحويل كل فريم،
       الـdisplay لأ. */
    if (arrowEl.style.display !== 'grid') arrowEl.style.display = 'grid';
    if (distEl.style.display !== 'block') distEl.style.display = 'block';
    const rot = 'translateX(-50%) translateX(-64px) rotate(' + deg + 'deg)';
    if (arrowEl.style.transform !== rot) arrowEl.style.transform = rot;
    const txt = (getLang() === 'en') ? (m + ' m') : (m + ' م');
    if (distEl.textContent !== txt) distEl.textContent = txt;
  }

  function dispose() {
    for (const m of meshes) { if (m.material) m.material.dispose(); m.dispose(); }
    meshes = []; gates = [];
    hideHud();   // b377: السهم ما يفضلش عايم بعد ما التحدي يخلص
  }

  function routeFor(c){
    const p=taxi.root.position, q=taxi.root.rotationQuaternion;
    const fx=q?2*(q.x*q.z+q.w*q.y):0, fz=q?1-2*(q.x*q.x+q.y*q.y):1;
    const span=c.gates===3?250:c.gates===4?325:400;
    let best=null, bestOk=null;
    for(const s of STREETS){
      const ns=s.axis==='z', along=ns?p.z:p.x, across=ns?p.x:p.z, forward=ns?fz:fx;
      const lo=s.from+25,hi=s.to-25;
      for(const dir of [-1,1]){
        const first=Math.max(lo+(dir<0?span:0),Math.min(hi-(dir>0?span:0),along+dir*25));
        const last=first+dir*span;
        const crossIsland=ns?23:14,alongIsland=ns?14:23;
        const islandAlong=ns?SQUARE.cz:SQUARE.cx,islandCross=ns?SQUARE.cx:SQUARE.cz;
        if(Math.abs(s.c-islandCross)<crossIsland+8&&Math.min(first,last)<islandAlong+alongIsland+8&&Math.max(first,last)>islandAlong-alongIsland-8)continue;
        const cost=Math.hypot(first-along,s.c-across)+(1-dir*forward)*10;
        const room0 = dir > 0 ? (hi - 30) - first : first - (lo + 30);
        if (!best || cost < best.cost) best = { cost, s, first, dir, room: room0 };
        /* b394: كان بيرفض أول شارع مساحته أقل من ٦٠٪ وخلاص — فتحدي «وسط البلد» كان
           بيرفض يبدأ من مواقع كتير («مفيش مساحة للمسار هنا»). دلوقتي بندوّر على كل
           الشوارع وبنختار الأقرب **اللي مساحته كافية**، وبعدها الأقرب عمومًا. */
        if (room0 >= span * 0.6 && (!bestOk || cost < bestOk.cost)) bestOk = { cost, s, first, dir, room: room0 };
      }
    }
    if (bestOk) best = bestOk;
    if(!best)return [];
    /* b377: المسافة كانت ممكن تطلع من آخر الشارع (أو من حدود المدينة) فالبوابة الأخيرة
       تقع على الفراغ واللاعب يفضل يدوّر عليها. بنقصّ المدى على اللي الشارع بيسمح بيه. */
    const s0=best.s, lo0=s0.from+30, hi0=s0.to-30;
    if (hi0 <= lo0) return [];   // شارع أقصر من ٦٠م — مفيش مسار أصلاً
    let span2=span;
    const room = best.dir>0 ? hi0-best.first : best.first-lo0;
    if (room < span2) span2 = Math.max(60, room);
    const end0 = Math.max(lo0, Math.min(hi0, best.first + best.dir*span2));
    return Array.from({length:c.gates},(_,i)=>{
      const f = c.gates>1 ? i/(c.gates-1) : 0;
      const tt = best.first + (end0-best.first)*f, s=best.s;
      return s.axis==='z'?{x:s.c,z:tt}:{x:tt,z:s.c};
    });
  }

  function start(id) {
    const c = CHALLENGES.find((x) => x.id === id);
    if (!c) return;
    /* b373: كان ممكن يبدأ تحدي وسط سباق أو وسط مشوار — الحلقة والبوابات بتتولّد فوق
       اللي شغال. التحدي بيمشي في المدينة الفاضية بس. */
    try { if (opts && opts.canStart && !opts.canStart()) { if (hud && hud.toast) hud.toast('خلّص اللي في إيدك الأول', 2600, 'warn'); return; } } catch (e) {}
    dispose();
    if (resEl) { clearTimeout(resTimer); resEl.style.opacity = '0'; resEl.style.display = 'none'; }
    /* b481 (مينا): «دريفت الليل» كان بيتلعب في عز النهار — اسم بيفضح اللعبة.
       التحدي اللي عليه night:true بيحطّ اللعبة على الليل، وأول ما يخلص بترجع
       للوقت اللي اللاعب كان مختاره. */
    try { if (opts && opts.onNight) opts.onNight(!!c.night); } catch (e) {}
    /* b398: عدّاد الخدوش بقى من **نفس مصدر نظام التصادم** (hitLog بـcounted:true) مش من
       هبوط السرعة. قبل كده كان ٣ أرقام لنفس المحاولة: الشاشة بتعرض الضرر (٩)،
       الميدالية بتعدّ هبوطات (١-٢)، وhitLog بيعدّ تصادمات (٥). */
    let hitBase = 0;
    try { hitBase = (opts && opts.hitCount) ? opts.hitCount() : 0; } catch (e) { hitBase = 0; }
    st = { id, kind: c.kind, idx: 0, elapsed: 0, score: 0, damage: 0, lastSpeed: Math.abs(taxi.speed), hitBase, hits: 0 };
    lastTick = 0;
    if (c.kind === 'trial') {
      const route = routeFor(c);
      if (!route.length) {   // b379: مسار فاضي = بوابات متراصة وجايزة باطلة
        st.id = null; st.kind = null;
        if (hud.toast) hud.toast((getLang() === 'en') ? 'No room for this route here' : 'مفيش مساحة للمسار هنا — جرّب من مكان تاني', 3000, 'warn');
        return;
      }
      /* b379: الهدف الزمني كان ثابت (٩٥/١٣٠/١٦٠ ث) مهما كان طول المسار — فلو المسار
         اتقصّر، التحدي يبقى ببلاش. الهدف بقى مربوط بطول المسار الفعلي. */
      {
        const f0 = route[0], l0 = route[route.length - 1];
        const spanUsed = Math.hypot(l0.x - f0.x, l0.z - f0.z);
        st.target = Math.min(c.target, Math.max(40, Math.round(spanUsed / 2.2) + 20));
      }
      for (const [i,g] of route.entries()) {
        const ring = MeshBuilder.CreateTorus('chGate' + i, { diameter: 11, thickness: 0.6, tessellation: 24 }, scene);
        ring.rotation.x = Math.PI / 2; ring.position.set(g.x, 3.2, g.z);
        const mat = new StandardMaterial('chMat' + i, scene);
        mat.emissiveColor = new Color3(1, 0.55, 0.15); mat.diffuseColor = new Color3(0, 0, 0);
        mat.disableLighting = true; ring.material = mat; ring.isPickable = false;
        meshes.push(ring); gates.push({ x: g.x, z: g.z, mat });
      }
    }
    // سطر البداية كان عربي دايمًا حتى في وضع en
    if (hud.setJob) hud.setJob(c.icon + ' ' + (getLang() === 'en' ? t(c.name) + ' · Start' : c.name + ' · ابدأ'));
    if (box) box.hidden = true;
  }

  /* b447: نصوص نتيجة التحدي كانت عربي متجمّد في مواضع النداء (مش في القاموس)،
     فبانر الفشل الإنجليزي كان بيطلع «No Scratches · خدشت العربية». */
  const RSN = (ar, en) => (isEn() ? en : ar);
  function finish(ok, text, elapsed) {
    try { if (opts && opts.onNight) opts.onNight(false); } catch (e) {}   // b481: النتيجة = نرجع النهار
    hideHud();   // b380: السهم كان بيفضل ظاهر ٨-١٢ ث بعد الفشل (النجاح كان بينضّفه)
    const c = CHALLENGES.find((x) => x.id === st.id);
    if (!c) return null;   // b374: نداء من غير تحدي شغال كان بيرمي TypeError ويوقف الفريم
    const walletBefore=jobs.money();
    let reward=0, medal=null;
    if (ok) {
      /* b386: كل ميدالية بتتقبض مرة واحدة. التحسين بيقبض فرق المستوى الجديد بس. */
      const value = c.kind === 'trial' ? Math.max(0.1, elapsed) : st.score;
      medal = c.kind === 'nodamage'
        ? ((st.hits || 0) === 0 ? 'gold' : (st.hits === 1 ? 'silver' : (st.hits === 2 ? 'bronze' : null)))
        : tierOf(c, value);
      if (medal) {
        const md = readMedals();
        const got = md[c.id] || {};
        for (const tier of TIER_ORDER) {
          if (!got[tier]) {
            got[tier] = true;
            reward += Math.round(c.prize * TIER_SHARE[tier]);
          }
          if (tier === medal) break;
        }
        md[c.id] = got; writeMedals(md);
        if (reward > 0) jobs.addMoney(reward);
      }
      const previous=rec[c.id];
      if(c.kind==='trial'){
        // Old saves contain numeric zeros, not valid trial records.
        const seconds=Math.max(.1,Math.round(elapsed*10)/10);
        rec[c.id]={seconds:Number.isFinite(previous?.seconds)&&previous.seconds>0?Math.min(previous.seconds,seconds):seconds};
      }else rec[c.id]=Math.max(Number.isFinite(previous)?previous:0,Math.round(st.score));
      writeRec(rec);
    }
    /* b442: الميدالية والجنيه كانوا عربي متجمّدين، فسطر نتيجة التحدي الإنجليزي كان
       بيطلع «· ميدالية دهب · +150 ج.م» وسط نص إنجليزي. */
    const medalEn = { 'ذهب': 'Gold', 'فضة': 'Silver', 'برونز': 'Bronze' };
    const tail = ok ? ((medal ? (isEn() ? ' · ' + (medalEn[TIER_NAME[medal]] || 'Gold') + ' medal' : ' · ميدالية ' + TIER_NAME[medal]) : '') + (reward ? ' · +' + reward + (isEn() ? ' EGP' : ' ج.م') : '')) : '';
    /* b448: ✅/❌ كانوا بيطلعوا مربع فاضي (الخط مش فيه الإيموجي). بقى حرف في دايرة
       ملونة مرسومة بالـCSS — مضمون على أي خط. */
    const badge = '<span style="display:inline-block;width:18px;height:18px;line-height:18px;border-radius:50%;' +
      (ok ? 'background:#2ECC71;color:#06141A' : 'background:#E5484D;color:#fff') +
      ';font:900 12px system-ui;vertical-align:-3px;margin-inline-end:6px">' + (ok ? '✓' : '✕') + '</span>';
    const nameTxt = (getLang() === 'en' ? t(c.name) : c.name);
    const line = badge + nameTxt + ' · ' + text + tail;            // HTML للبانر
    const lineTxt = (ok ? '✓ ' : '✕ ') + nameTxt + ' · ' + text + tail;   // نص عادي لسطر الـjob
    try { const a = opts && opts.audio && opts.audio(); if (a && a.chime) a.chime(ok ? 'win' : 'lose'); } catch (e) {}   // b381
    if (hud.setJob) hud.setJob(lineTxt);
    /* b378: سطر النتيجة كان بيتمسح في نفس الفريم لأن نظام المشاوير بيكتب سطر المشوار
       كل فريم — فالتوست هو اللي بيعرض النتيجة فعلاً. */
    /* b446 (مينا): النتيجة كانت بتطلع مرتين، فلما شلت التكرار خليت التوست هو الأساسي
       والبانر احتياطي — وده غلط: التوست بيتسرق من توست تاني في نفس الخانة أو بيتغطّى،
       فالتحدي اللي بيخلص بسكور صفر كان بيعدّي من غير أي رسالة. البانر بقى هو الوحيد:
       ثابت فوق الكل ٦ ثواني ومش ممكن يتسرق. مفيش توست للنتيجة خالص. */
    /* b379: التوست بيتقطع بأي تحذير أو بيتخفي لو كارت مشوار مفتوح. بانل نتيجة ثابت
       فوق الكل هو الضمان الوحيد إن اللاعب يشوف نتيجته. */
    try { showResultBanner(line, ok); } catch (e) {}
    lastResult = { id: c.id, ok: !!ok, medal: medal || null, at: performance.now() };
    st.id = null; st.kind = null;
    dispose();
    // paidNow = الفلوس اتحركت في النداء ده؛ alreadyPaid = التحدي ده اتقبض قبل كده
    return {id:c.id,ok,reward,medal,medals:readMedals()[c.id]||{},walletBefore,walletAfter:jobs.money(),best:bestFor(c),paidNow:reward>0,alreadyPaid:reward===0&&!!readPaid()[c.id]};
  }

  // ترحيل حفظ قديم: أفضل نتيجة محفوظة من غير علامة دفع معناها إن الجايزة اتقبضت قبل ما العلامة توجد
  (function migratePaid(){
    const paid=readPaid(); let changed=false;
    /* b386: أي تحدي اتقبض جايزته قبل الميداليات = برونز مقبوض. مفيش دبل. */
    const md0 = readMedals(); let mdChanged = false;
    for (const c of CHALLENGES) {
      if (paid[c.id] && !(md0[c.id] && md0[c.id].bronze)) { md0[c.id] = { ...(md0[c.id] || {}), bronze: true }; mdChanged = true; }
    }
    if (mdChanged) writeMedals(md0);
    for (const c of CHALLENGES) {
      if (paid[c.id]) continue;
      const r=rec[c.id];
      const hasBest = c.kind==='trial' ? (Number.isFinite(r?.seconds)&&r.seconds>0) : (Number.isFinite(r)&&r>0);
      if (hasBest) { paid[c.id]=true; changed=true; }
    }
    if (changed) writePaid(paid);
    /* b394: الميداليات اللي اتاخدت بالعتبات الغلط بتتحسب من جديد من أفضل زمن محفوظ.
       الفلوس المقبوضة بتفضل مع اللاعب — بس الميدالية لازم تعبّر عن الزمن الحقيقي. */
    {
      const md = readMedals(); let mdCh = false;
      for (const c of CHALLENGES) {
        if (c.kind !== 'trial') continue;
        const r = rec[c.id];
        const best = (Number.isFinite(r && r.seconds) && r.seconds > 0) ? r.seconds : null;
        const tier = best ? tierOf(c, best) : null;
        const want = { bronze: !!tier, silver: tier === 'gold' || tier === 'silver', gold: tier === 'gold' };
        const cur = md[c.id] || {};
        if (cur.bronze !== want.bronze || cur.silver !== want.silver || cur.gold !== want.gold) { md[c.id] = want; mdCh = true; }
      }
      if (mdCh) writeMedals(md);
    }
  })();

  const bestFor=c=>{
    const r=rec[c.id];
    return c.kind==='trial'?(Number.isFinite(r?.seconds)&&r.seconds>0?r.seconds:null):
      Number.isFinite(r)&&r>0?r:null;
  };
  const finishTrial=(c,secs,tgt)=>finish(secs<=(tgt||c.target),secs.toFixed(1)+(isEn()?' s':' ث'),secs);
  const finishDrift=c=>finish(st.score>=c.target,(isEn()?'Score ':'سكور ')+Math.round(st.score));
  function finishForQA(id,values){
    if(st.id!==id||!st.kind)return {error:'Start the matching challenge first'};
    const c=CHALLENGES.find(x=>x.id===id);
    if(c.kind==='trial'){
      if(!Number.isFinite(values?.seconds)||values.seconds<=0)return {error:'Expected a positive time in seconds'};
      return finishTrial(c,values.seconds,st.target||c.target);
    }
    if(c.kind==='drift'){
      if(!Number.isFinite(values?.score)||values.score<0)return {error:'Expected a nonnegative score'};
      if(values.seconds!==undefined&&(!Number.isFinite(values.seconds)||values.seconds<c.duration))return {error:'Drift must run for its full duration'};
      st.score=values.score;
      return finishDrift(c);
    }
    if (c.kind === 'nodamage') {
      /* b396: مسار «بدون خدش» مكانش ليه فحص — بقى يقبل عدد خبطات ومترات. */
      if (!Number.isFinite(values?.hits) || values.hits < 0) return { error: 'Expected hits (>= 0)' };
      st.hits = values.hits;
      st.score = Number.isFinite(values?.meters) ? values.meters : c.target + 1;
      if (st.hits >= 3) return finish(false, RSN('خدشت العربية', 'You scratched the car'));   // b400: نفس قاعدة اللعب
      return finish(true, RSN('وصلت نضيف', 'Arrived clean'));
    }
    return {error:'Probe supports timed, drift and nodamage challenges'};
  }
  function resetForQA(id){
    if(!CHALLENGES.some(x=>x.id===id))return {error:'Unknown challenge'};
    const paid=readPaid(); delete paid[id]; writePaid(paid);
    delete rec[id]; writeRec(rec);
    if(st.id===id){ st.id=null; st.kind=null; dispose(); }
    return {id,cleared:true};
  }
  function snapshot(){
    const c=CHALLENGES.find(x=>x.id===st.id);
    return {id:st.id,active:!!c,remaining:c&&c.kind!=='nodamage'?Math.max(0,(c.duration??c.target)-st.elapsed):null,
      score:c?st.score:0,best:c?bestFor(c):null};
  }

  function warnLastTen(left) {
    if (left > 10 || st.warned) return;
    st.warned = true;
    try { opts?.audio?.()?.chime?.('warn'); } catch (e) {}
  }

  function update(dt, driftMeters) {
    if (!st.kind) return;
    const c = CHALLENGES.find((x) => x.id === st.id);
    const p = taxi.root.position;
    const sp = Math.abs(taxi.speed);
    // update() only runs on unpaused gameplay frames. Keep the timer on that same clock.
    const _n = now();
    if (!lastTick) lastTick = _n;
    const rawDt = Math.min(1.0, Math.max(0, (_n - lastTick) / 1000));
    lastTick = _n;
    st.elapsed += rawDt;
    const secs=st.elapsed;

    if (st.kind === 'trial') {
      const g = gates[st.idx];
      if(!g){finish(false,RSN('المسار مش متاح','Route unavailable'));return;}
      const d = Math.hypot(g.x - p.x, g.z - p.z);
      if (d < 10) {   // b374: ٧م كانت ضيقة — عدّية على ٨م ماكانتش بتتحسب والعدّاد يكمل للفشل
        try { const a = opts && opts.audio && opts.audio(); if (a && a.chime) a.chime('gate'); } catch (e) {}   // b381
        g.mat.emissiveColor = new Color3(0.3, 0.4, 0.4);
        st.idx++;
        if (st.idx >= gates.length) { finishTrial(c,secs,st.target||c.target); return; }
      }
      paintArrow();
      const tgt = st.target || c.target;
      const left = Math.max(0, Math.round(tgt - secs));
      warnLastTen(left);
      if (hud.setJob) hud.setJob(getLang() === 'en'
        ? `${c.icon} ${t(c.name)} · Gate ${st.idx + 1}/${gates.length} · ${left}s left`
        : `${c.icon} ${c.name} · بوابة ${st.idx + 1}/${gates.length} · فاضل ${left} ث`);
      if (secs > (st.target || c.target)) finish(false, RSN('فات الوقت', 'Time ran out'));
      return;
    }

    if (st.kind === 'drift') {
      if (driftMeters > 0) st.score += driftMeters * 12;
      const left = Math.max(0, Math.round(c.duration - secs));
      if (secs < c.duration) warnLastTen(left);
      if (hud.setJob) {
        const score = Math.round(st.score);
        hud.setJob(getLang() === 'en' ? `${c.icon} ${t(c.name)} · Score ${score} · ${left}s left` : `${c.icon} ${c.name} · سكور ${score} · فاضل ${left} ث`);
      }
      if (secs >= c.duration) finishDrift(c);
      return;
    }

    if (st.kind === 'nodamage') {
      // خبطة = هبوط مفاجئ في السرعة (فرق أكتر من 7 م/ث في فريم)
      // Compare the session counter with the baseline captured for this attempt.
      st.hits = Math.max(0, (opts?.hitCount?.() ?? st.hitBase) - st.hitBase);
      const drop = st.lastSpeed - sp;
      /* b397: «الوقوف عشان تركب الراكب» كان بيتحسب خبطة! أي هبوط سرعة > ٧ م/ث = خدش،
         وده بيحصل طبيعي وانت بتوقف للراكب — فالتحدي كان بيفشل بعد ثواني من الركوب
         (مينا: «شريط التحدي اختفى بعد ٥ ثواني»). الخدش الحقيقي = هبوط مفاجئ والعربية
         لسه ماشية (أكتر من ٣ م/ث بعد الهبوط). الوقوف الكامل مش خدش. */
      const stillMoving = sp > 3;
      /* b397: الخبطة الواحدة كانت بتتحسب ٩ مرات — الفيزيك بيرتد على كذا فريم بعد الاصطدام،
         وكل فريم فيه هبوط > ٧ يتعدّ خبطة جديدة. ديبونس ٦٠٠ مللي بين الخبطات. */
      const _nowMs = now();
      const sinceHit = _nowMs - (st.lastHitAt || 0);
      if (drop > 7 && stillMoving && sinceHit > 600) { st.damage += drop; st.lastHitAt = _nowMs; }   // b398: الضرر لشرط الفشل بس — العدّاد من hitLog
      st.lastSpeed = sp;
      // العدّاد مش بيتقدم غير والزبون راكب — من غير زبون مفيش مسافة بتتحسب، فالنص بيقولها
      const aboard = !!(jobs && jobs.state && jobs.state().state === 'drop');
      if (hud.setJob) hud.setJob(c.icon + ' ' + (getLang() === 'en' ? t(c.name) : c.name) + ' ' + t('· خدوش') + ' ' + (st.hits || 0) + ' · ' +
        (aboard ? t('· اتحرك') + ' ' + c.target + (getLang() === 'en' ? ' m' : ' م') : (getLang() === 'en' ? 'head to your passenger' : 'روح للراكب')));
      if (aboard) st.score += sp * rawDt;   // b373: النص بيقول «لازم راكب» والعدّاد كان بيمشي من غيره
      /* b399: شرط الفشل كان على **ضرر هبوط السرعة** — مصدر تاني غير عدّاد الخدوش اللي
         الميدالية بتقراه، فكانت محاولة تنتهي بفشل والعدّاد صفر. اتشال: التحدي بيخلص
         لما توصل الهدف، والميدالية بتتحسب من عدد التصادمات المسجّلة في hitLog بس.
         ٣+ خبطة = خلصت من غير ميدالية (قرار المالك). */

      /* b400: ٣ خدوش أو أكتر = فشل. التحدي اسمه «بدون خدش» — مايصحّش يخلص «ناجح» بـ١٠ خدوش. */
      if ((st.hits || 0) >= 3) { finish(false, RSN('خدشت العربية', 'You scratched the car')); return; }
      if (st.score > c.target) finish(true, RSN('وصلت نضيف', 'Arrived clean'));
    }
  }

  /* b374: مفيش إلغاء — التحدي كان بيفضل شغال في الخلفية لو اللاعب بدأ سباق أو فتح الجراج.
     stop() بتلغي التحدي وترجّع سطر المشوار. */
  function stop() {
    if (!st.id) return false;
    st.id = null; st.kind = null; lastTick = 0;
    dispose();
    try { if (opts && opts.onNight) opts.onNight(false); } catch (e) {}   // b481: نرجع النهار
    if (hud.setJob) hud.setJob((getLang() === 'en') ? 'Waiting for a new trip…' : 'استنى مشوار جديد…');
    return true;
  }

  const dg = (s) => String(s);   /* b464: أرقام لاتينية في كل حاجة */   // b385: أرقام عربية جوه صفحة عربية
  function render() {
    if (!list) return;
    const html = CHALLENGES.map((c) => {
      const en = getLang() === 'en';
      const r=rec[c.id],unit=en?(c.kind==='trial'?'s':c.kind==='drift'?'pts':'m'):(c.kind==='trial'?'ث':c.kind==='drift'?'نقطة':'متر');
      const best=c.kind==='trial'?(Number.isFinite(r?.seconds)&&r.seconds>0?r.seconds.toFixed(1):null):
        Number.isFinite(r)&&r>0?String(r):null;
      const md=readMedals()[c.id]||{};
      /* b394: الدواير كانت بتاخد لون الـCSS فطلعت أبيض/أصفر/ذهبي غامق. لون صريح لكل ميدالية. */
      const MEDAL_COLOR = { bronze: '#c98a4b', silver: '#cfd8e3', gold: '#f5c542' };
      const med = TIER_ORDER.map((tier) => {
        const got=!!md[tier];
        const nm=en?TIER_NAME_EN[tier]:TIER_NAME[tier];
        const col = got ? MEDAL_COLOR[tier] : '#3a4653';
        return '<span class="cmedal" title="'+nm+'" style="color:'+col+';font-weight:800">'+(got?'●':'○')+' '+nm+'</span>';
      }).join(' ');
      const goal=en?(c.kind==='drift'?`${c.target} pts in ${c.duration}s`:
        c.kind==='nodamage'?`${c.target} m without a scratch`:`${c.target} s`)
        :(c.kind==='drift'?`${dg(c.target)} نقطة في ${dg(c.duration)} ث`:
        c.kind==='nodamage'?`${dg(c.target)} متر من غير خدش`:`${dg(c.target)} ث`);
      const nm=en?t(c.name):c.name, ds=en?t(c.desc):c.desc;
      return '<button class="crow" data-ch="'+c.id+'"><b>'+c.icon+' '+nm+'</b>'+
        '<span>'+ds+'</span><div class="cmeta"><span class="cgoal">'+(en?'Goal ':'الهدف ')+goal+'</span>'+
        '<span class="cbest">'+(en?'Best ':'أفضل ')+(best===null?'— ('+unit+')':best+' '+unit)+'</span>'+
        '<i>'+med+'</i></div></button>';
    }).join('');
    list.innerHTML = html;
  }

  if (box) box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) { if (e.target === box) box.hidden = true; return; }
    if (b.dataset.ch) start(b.dataset.ch);
    if (b.dataset.close) box.hidden = true;
  });

  function medalState(id) {
    const c = CHALLENGES.find((x) => x.id === id);
    if (!c) return null;
    return { medals: readMedals()[id] || {}, best: bestFor(c), tiers: tiersFor(c), prize: c.prize, kind: c.kind };
  }

  return {
    open() { rec=readRec();render(); if (box) box.hidden = false; },
    medalState,
    /* b395: توزيع أفضل النتايج لكل تحدي — بيتقرا من الكونسول أو من الهوك عشان نراجع
       العتبات على بيانات حقيقية بعد أسبوع لعب. */
    stats: () => CHALLENGES.map((c) => ({ id: c.id, kind: c.kind, best: bestFor(c), medals: readMedals()[c.id] || {},
      live: (st.id === c.id) ? { hitThreshold: opts?.hitThreshold?.() ?? null, hitsCounted: st.hits || 0, hitsDisplayed: st.hits || 0, damage: +(st.damage || 0).toFixed(1), elapsed: +(st.elapsed || 0).toFixed(1) } : null })),
    /* b398: التشخيص — نفس الرقم اللي على الشاشة ونفس اللي الميدالية بتقراه. */
    /* b401: `outcome` بقى بيتحسب من **نفس بوابة القبض** — يعني بس بعد ما التحدي يخلص فعلًا
       (نجاح أو فشل). المحاولة الملغية (ونش/مشوار اتلغى) بترجع null، مش 'gold'.
       والنتيجة المتوقعة لو خلّصت دلوقتي بقت في `wouldBe` عشان ما تتلخبطش بالنتيجة الفعلية. */
    diag: () => {
      const c = CHALLENGES.find((x) => x.id === st.id);
      const hits = st.hits || 0;
      const wouldBe = (c && c.kind === 'nodamage') ? (hits >= 3 ? 'failed' : hits === 0 ? 'gold' : hits === 1 ? 'silver' : 'bronze') : null;
      const fresh = lastResult && (performance.now() - lastResult.at) < 8000;
      const outcome = fresh ? (lastResult.ok ? (lastResult.medal || null) : 'failed') : null;
      return { id: st.id, hits, damage: +(st.damage || 0).toFixed(1), hitBase: st.hitBase || 0, source: 'economy.countedImpacts', hitThreshold: opts?.hitThreshold?.() ?? null, outcome, wouldBe, lastResult: lastResult ? { id: lastResult.id, ok: lastResult.ok, medal: lastResult.medal, msAgo: Math.round(performance.now() - lastResult.at) } : null };
    },
    syncClock: () => { lastTick = now(); },   // b373/b383: زي عدّاد السباق
    stop,
    close() { if (box) box.hidden = true; },
    start, update, finishForQA, resetForQA, snapshot,
    active: () => st.id
  };
}
