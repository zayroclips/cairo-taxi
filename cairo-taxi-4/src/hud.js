// واجهة عربية RTL + مستويات الجودة + قياس الأداء
import { PRESETS, isPhone } from './quality.js';
import { now } from './clock.js';   // b383: مؤقّت المشوار على ساعة اللعبة
import { isEn, money, num, t as tr, tLine, translateTree } from './i18n.js';
import { streetAt } from './city.js';
import { cgMidgame } from './cg-bridge.js';

export function createHUD(opts) {
  const warnAt = {};   // آخر مرة اتعرض فيها كل تحذير (فترة التهدئة)
  const qgrp = document.getElementById('qgrp');
  const tgrp = document.getElementById('tgrp');
  const kmh = document.getElementById('kmh');
  const paxEl = document.getElementById('paxPanel');
  let pausedChip = null;
  let paxAcc = 0, paxSig = '', paxBusy = false, paxCollapsed = true, paxWasIdle = false, paxWasMoving = false, curKmh = 0;
  // بانل الزباين على جنب الشاشة: اسم + مسافة + أجرة متوقعة، واللاعب هو اللي يختار
  function paintPax() {
    if (!paxEl) return;
    // الـHUD بياخد jobs من opts مباشرة — مش من window.__ct4 (ده موجود في بيلد ?qa=1 بس)
    const jb = opts.jobsRef ? opts.jobsRef() : null;
    if (!jb || !jb.candidates || !jb.debug) return;
    const st = jb.debug().state;
    const list = (st === 'idle') ? (jb.candidates() || []) : [];
    const tog = document.getElementById('paxToggle');
    // لما يكون فيه توست فوق: البانل والزرار بينزلوا تحته بدل ما يختفوا
    const narrow = window.innerWidth <= 520;
    // بنحسب التوستات من مصدرها مباشرة (مش من كلاس على body) عشان البانل ما يغطّيهوش سطر التدريب
    const liveToasts = (typeof TOASTS !== 'undefined') ? TOASTS.filter((t) => t.until > performance.now()).length : 0;
    const shift = narrow ? 116 * liveToasts : 0;
    if (!narrow && paxEl.style.top) { paxEl.style.top = ''; paxEl.style.maxHeight = ''; }   // تحويل من موبايل لشاشة كبيرة: نشيل التنسيق المضمّن
    if (narrow) {
    }
    if (tog && narrow) tog.style.top = (64 + shift) + 'px';
    if (!list.length) {
      if (paxEl.classList.contains('on')) { paxEl.classList.remove('on'); paxSig = ''; }
      if (tog) tog.style.display = 'none';
      return;
    }
    // البانل بيتقفل لزرار صغير طول ما العربية ماشية، ويفتح لوحده لما تقف — مش بس وقت المشوار
    const moving = curKmh > 6;   // curKmh بتتحدّث في update — paintPax مش شايفة taxi
    paxWasMoving = moving;   // مفيش فتح/قفل تلقائي: اللاعب هو اللي بيفتح اللوحة
    paxWasIdle = (st === 'idle');
    if (tog) {
      tog.style.display = 'block';   // '' كان بيرجّع display:none من الـCSS فالزرار ما كانش بيبان خالص
      const want = paxCollapsed ? (isEn() ? (list.length + ' passengers nearby · tap ⚙') : (num(list.length) + ' ركاب قريبين · اضغط ⚙')) : '×';
      if (tog.textContent !== want) tog.textContent = want;
    }
    syncPaxChip();
    if (paxLocked) { if (paxEl && paxEl.classList.contains('on')) { paxEl.classList.remove('on'); paxSig = ''; } return; }
    if (paxCollapsed) { if (paxEl.classList.contains('on')) { paxEl.classList.remove('on'); paxSig = ''; } return; }
    const sig = list.map(o => o.id + ':' + o.dist + ':' + o.fare + ':' + o.kindId + ':' + o.tipExp + ':' + o.road).join('|');
    if (sig === paxSig && paxEl.classList.contains('on')) return;
    paxSig = sig;
    paxEl.innerHTML = '<div class="ph">' + (isEn() ? 'Choose a passenger' : tr('اختار راكب')) + '</div>' + list.map(o =>
      '<button data-pax="' + o.id + '"><b><span>' + o.name + '</span><em>' + (o.fare ? '~' + money(o.fare, 'hud') : '—') + '</em></b>' +
      '<i><u class="k-' + (o.kindId || 'normal') + '">' + tr(o.kind || 'عادي') + '</u>' + (isEn() ? (' · ' + (o.road || '—') + ' m') : (' · ' + (o.road ? num(o.road) : '—') + ' م')) + '</i>' +
      '<s>' + (isEn() ? ('You: ' + o.dist + ' m') : ('عليك ' + num(o.dist) + ' م')) + (o.tipExp ? (isEn() ? (' · Tip ~' + o.tipExp) : (' · بقشيش ~' + num(o.tipExp))) : '') + '</s></button>').join('');
    paxEl.classList.add('on');
  }
  let paxLocked = false;   // الخريطة الكبيرة مفتوحة = البانل مقفول وميقدرش يرجع لوحده
  function syncPaxChip() {
    const chip = document.getElementById('dailyChip');
    if (!chip) return;
    const openNow = !!(paxEl && paxEl.classList.contains('on') && !paxCollapsed);
    chip.style.visibility = openNow ? 'hidden' : '';
  }
  const paxTog = document.getElementById('paxToggle');
  // تبديل اللغة من الإعدادات: البانل والزرار لازم يتعاد رسمهم بالنص الجديد
  try { document.addEventListener('ct4:lang', () => { paxSig = ''; if (paxTog) paxTog.textContent = ''; }); } catch (e) {}
  // b326: سطر المهمة بيتفتح بالضغط (كان pointer-events:none فمفيش ضغط بيوصل أصلاً)
  try {
    const jobBox = document.getElementById('job');
    if (jobBox) {
      jobBox.setAttribute('role', 'button');
      jobBox.setAttribute('tabindex', '0');
      jobBox.setAttribute('aria-label', 'المشوار — افتح الخريطة');
      const act = () => { try { if (opts && opts.onMap) opts.onMap(); else jobBox.classList.toggle('open'); } catch (e) { throw e; } };
      jobBox.addEventListener('click', act);
      jobBox.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
    }
  } catch (e) {}
  if (paxTog) paxTog.addEventListener('click', () => { paxCollapsed = !paxCollapsed; paxSig = ''; try { paintPax(); } catch (e) {} });
  if (paxEl) paxEl.addEventListener('click', (ev) => {
    const b = ev.target && ev.target.closest ? ev.target.closest('button[data-pax]') : null;
    if (!b || paxBusy) return;
    const id = parseInt(b.getAttribute('data-pax'), 10);
    if (!isFinite(id)) return;
    paxBusy = true;
    try { const jb = opts.jobsRef ? opts.jobsRef() : null; if (jb && jb.choose) jb.choose(id); } finally {
      paxEl.classList.remove('on'); paxSig = ''; paxCollapsed = false;
      setTimeout(() => { paxBusy = false; }, 800);
    }
  });
  const perf = opts.perf || { draws: 0, max: 0 };
  let lastCash = null;
  const streetAr = document.querySelector('#street .ar');
  const streetEn = document.querySelector('#street .en');
  const jobEl = document.querySelector('#job .ar');
  /* b335: سطر المشوار كان بيفضل على الشاشة للأبد بعد ما المشوار يخلص.
     بقى ينمسح لوحده بعد مدة، وأي سطر جديد بيلغي المؤقت. */
  let jobClearTimer = 0;
  const armJobClear = (ms) => {
    if (jobClearTimer) clearTimeout(jobClearTimer);
    jobClearTimer = setTimeout(() => {
      jobClearTimer = 0;
      if (!jobEl) return;
      jobEl.dataset.jobText = ''; jobEl.textContent = '';
      const bx = jobEl.parentElement;
      if (bx) { bx.style.maxHeight = ''; bx.style.overflow = ''; }
    }, ms || 7000);
  };
  const cashEl = document.getElementById('cash');
  const fuelBar = document.getElementById('fuelbar');
  const fuelLbl = fuelBar ? fuelBar.parentNode.querySelector('b') : null;
  const turbLbl = (() => { const b = document.getElementById('turbbar'); return b ? b.parentNode.querySelector('b') : null; })();
  let fuelTxt = '', turbTxt = '';
  const dmgBar = document.getElementById('dmgbar');
  const turbBar = document.getElementById('turbbar');
  // سطر الإرشاد ناحية الهدف (لف يمين في شارع …)
  let guideEl = null, guideTxt = '';
  let timerEl = null, timerInt = 0, timerDeadline = 0, abandonEl = null, abandonKey = null;
  function paintTimer() {
    if (!timerEl) return;
    const s = Math.max(0, Math.round((timerDeadline - now()) / 1000));
    const mmss = s >= 60 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : '0:' + String(s).padStart(2, '0');
    /* b529 (الإدارة): المؤقّت كان بيرسم 2:13 لاتيني — في العربي بقى ٢:١٣ */
    const clockShown = isEn() ? mmss : mmss.replace(/[0-9]/g, (d) => '0123456789'[d]);
    // عدّادين مختلفين في نفس الشاشة: ده وقت المشوار الكلي، والتاني «الراكب مستني».
    // ونفس نمط التحذير على الاتنين: اللاعب مايخسرش مشوار من غير إنذار.
    if (s <= 10) {
      timerEl.textContent = tr('فاضل ') + s + tr(' ث — استعجل!');
      timerEl.style.background = 'rgba(190,20,26,.96)';
      timerEl.style.borderColor = 'rgba(255,140,140,.75)';
      timerEl.style.font = '900 19px system-ui,Tahoma,sans-serif';
    } else if (s <= 30) {
      timerEl.textContent = tr('فاضل ') + s + tr(' ث — استعجل');
      timerEl.style.background = 'rgba(150,70,10,.94)';
      timerEl.style.borderColor = 'rgba(255,190,120,.6)';
      timerEl.style.font = '900 17px system-ui,Tahoma,sans-serif';
    } else {
      timerEl.textContent = tr('وقت المشوار') + ' ' + clockShown;   // كان بيرسم العربي مباشرة
      timerEl.style.background = 'rgba(6,20,26,.72)';
      timerEl.style.borderColor = 'rgba(255,255,255,.16)';
      timerEl.style.font = '800 17px system-ui,Tahoma,sans-serif';
    }
  }
  let guideTimer = 0;
  function setGuide(txt) {
    if (txt === guideTxt) return;
    guideTxt = txt;
    if (!guideEl) {
      guideEl = document.createElement('div');
      guideEl.id = 'ct4guide';
      guideEl.style.cssText = 'margin-top:3px;padding-top:3px;border-top:1px solid rgba(255,200,0,.25);' +
        'color:#FFD24A;font:700 12.5px system-ui,Tahoma;direction:rtl;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis';
      const host = document.getElementById('job') || document.body;
      host.appendChild(guideEl);
    }
    guideEl.textContent = txt || '';
    guideEl.style.display = txt ? 'block' : 'none';
    // سطر التعليمات مش يقعد فوق الأسفلت للأبد: بيظهر ٥ ثواني وبعدها يختفي
    clearTimeout(guideTimer);
    if (txt) guideTimer = setTimeout(function () { if (guideEl) guideEl.style.display = 'none'; }, 5000);
  }
  // ---------- سهم اتجاه الهدف (أعلى الشمال) ----------
  // بيلف مع اتجاه العربية: 0° = الهدف قدامك بالظبط، +90° = على يمينك
  let navEl = null, navSvg = null, navPath = null, navA = 0, navShow = false, navCol = '';
  /* b1127 (الإدارة): سهم «فين أطلع من الحشر» — نفس سهم الملاحة بلون تحذيرى. */
  let wallUntil = 0, wallDir = 0;
  function ensureNav() {
    if (navEl) return navEl;
    navEl = document.createElement('div');
    navEl.id = 'ct4arrow';
    navEl.setAttribute('aria-hidden', 'true');
    navEl.innerHTML = '<svg viewBox="0 0 40 40"><path d="M20 4.5 L31.5 31.5 L20 25.4 L8.5 31.5 Z" fill="#FFC800"/></svg>';
    document.body.appendChild(navEl);
    navSvg = navEl.querySelector('svg');
    navPath = navEl.querySelector('path');
    return navEl;
  }
  function setNav(goal, taxi, dt) {
    const wallNow = performance.now() < wallUntil;
    if (!wallNow && (!goal || !taxi)) { if (navShow) { navShow = false; ensureNav().classList.remove('on'); } return; }
    if (!taxi) return;
    ensureNav();
    const p = taxi.root.position;
    /* b1127: لمدة ٣٫٥ ث بعد تحذير الحيطة، السهم بيشاور على الطريق المفتوح بدل الهدف. */
    const dx = wallNow ? Math.sin(wallDir) : (goal.x - p.x);
    const dz = wallNow ? Math.cos(wallDir) : (goal.z - p.z);
    const dist = Math.hypot(dx, dz);
    if (!wallNow && dist < 3) { if (navShow) { navShow = false; navEl.classList.remove('on'); } return; }
    if (!navShow) { navShow = true; navEl.classList.add('on'); }
    const q = taxi.root.rotationQuaternion;
    const yaw = q ? Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z)) : taxi.root.rotation.y;
    let rel = Math.atan2(dx, dz) - yaw;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    // الدوران بيلحق الزاوية على أقرب مسار (مش بيلف العكس لما يعدي 180°)
    let d = rel - navA;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    navA += d * Math.min(1, (dt || 0.016) * 14);
    navSvg.style.transform = 'rotate(' + (navA * 180 / Math.PI).toFixed(1) + 'deg)';
    const col = wallNow ? '#ff5a3c' : (goal.kind === 'drop' ? '#3DDC6A' : '#FFC800');
    if (col !== navCol) {
      navCol = col;
      navPath.setAttribute('fill', col);
      navEl.style.borderColor = col + '80';
    }
  }
  let turboW = -1;
  const comboChip = document.getElementById('combochip');
  // على التليفون «موبايل» هو المستوى المتاح؛ «متوسط» بيتشال عشان ميزانية الـdraws
  const order = isPhone() ? ['mobile'] : ['ultra', 'high', 'medium', 'mobile'];
  const qButtons = {};
  for (const k of order) {
    const b = document.createElement('button');
    b.textContent = PRESETS[k].label;
    b.onclick = () => opts.onQuality(k);
    qgrp.appendChild(b); qButtons[k] = b;
  }
  const sgrp = document.getElementById('sgrp');
  // ---------- لوحة التحكم ----------
  // كل القوايم اللي كانت سطر ممتد فوق الطريق بقت جوّه كارت صغير في النص،
  // مقفول افتراضيًا وبيتفتح من زرار واحد. بيتقفل بأول اختيار أو بضغطة برّه.
  const menuHost = document.getElementById('menu');
  const panel = document.getElementById('panel');
  let panelBtn = null;
  function closePanel() { if (panel && !panel.hidden) { panel.hidden = true; if (panelBtn) panelBtn.classList.remove('act'); } }
  function openPanel() { if (panel) { panel.hidden = false; if (panelBtn) panelBtn.classList.add('act'); } }
  if (menuHost && panel) {
    panelBtn = document.createElement('button');
    panelBtn.id = 'panelBtn';
    panelBtn.textContent = '⚙';
    panelBtn.title = tr('الجودة والوقت والصوت وأوضاع اللعب');
    panelBtn.setAttribute('aria-label', tr('لوحة التحكم'));
    panelBtn.onclick = (e) => { e.stopPropagation(); if (panel.hidden) openPanel(); else closePanel(); };
    menuHost.appendChild(panelBtn);
    // أي اختيار جوه الكارت بيقفله — ميفضلش مفتوح يحجب الطريق
    panel.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.id === 'panelClose') { closePanel(); return; }
      if (b.id === 'panelHome') { closePanel(); if (opts.onLobby) opts.onLobby(); return; }
      closePanel();
    });
    // ضغطة برّه الكارت (أو على العربية نفسها) بتقفله
    document.addEventListener('pointerdown', (e) => {
      if (panel.hidden) return;
      if (panel.contains(e.target) || e.target === panelBtn) return;
      closePanel();
    }, true);
    addEventListener('keydown', (e) => { if (e.key === 'Escape' || e.code === 'Escape') closePanel(); });
  }
  let muteBtn = null;
  /* b342: زرار الكتم بيقري الحالة الحقيقية من الصوت (مش بيقلب شكله على العميان)،
     وبيكتب حالته في النص وaria-pressed عشان أي حد (وQA) يقدر يقراها. */
  function paintMute(v) {
    if (!muteBtn) return;
    const off = !!v;
    muteBtn.classList.toggle('act', off);
    muteBtn.setAttribute('aria-pressed', off ? 'true' : 'false');
    muteBtn.textContent = off ? tr('كتم') : tr('صوت');
    muteBtn.title = off ? tr('الصوت مقفول — اضغط للتشغيل') : tr('الصوت شغال — اضغط للكتم');
  }
  // زراير أساسية (بتفضل على الشاشة في الموبايل) وزراير ثانوية (بتتنقل لقايمة الوقفة)
  const markSec = (b) => { b.classList.add('sec'); return b; };
  if (sgrp && opts.onMute) {
    muteBtn = document.createElement('button');
    muteBtn.textContent = tr('صوت');
    muteBtn.onclick = () => { const v = opts.onMute(); paintMute(!!v); };
    sgrp.appendChild(markSec(muteBtn));
    // الحالة الأولية من مصدر الصوت نفسه (لو اللاعب كان كاتم من الجلسة اللي فاتت)
    try { paintMute(opts.muted ? !!opts.muted() : false); } catch (e) { paintMute(false); }
  }
  let radioBtn = null, stationBtn = null;
  /* b1127 (الإدارة): زرار المحطة كان بيقول «محطة راديو» وبس — مش اسم المحطة اللي شغالة.
     بقى بيعرض اسمها، ولما مفيش اسم بيرجع للنص العام. */
  function paintStation(name) {
    if (!stationBtn) return;
    const nm = name ? String(name).trim() : '';
    stationBtn.textContent = nm ? (tr('محطة: ') + nm) : tr('محطة راديو');
    stationBtn.title = nm ? (tr('المحطة الحالية: ') + nm + ' · ' + tr('اضغط للمحطة التالية')) : tr('محطة الراديو التالية');
  }
  function paintRadio(name, on) {
    if (radioBtn) {
      radioBtn.textContent = on ? tr('راديو · ') + (name || '') : tr('راديو مقفول');
      radioBtn.classList.toggle('act', !!on);
      radioBtn.title = on ? tr('الراديو شغال — ') + (name || '') : tr('الراديو مقفول');
    }
    if (stationBtn) paintStation(name);
  }
  if (sgrp && opts.onRadio) {
    radioBtn = document.createElement('button');
    radioBtn.textContent = tr('راديو');
    radioBtn.onclick = () => {
      const on = opts.onRadio();
      const nm = opts.stationName ? opts.stationName() : '';
      paintRadio(nm, !!on);
    };
    radioBtn.classList.toggle('act', true);
    sgrp.appendChild(markSec(radioBtn));
  }
  if (sgrp && opts.onStation) {
    stationBtn = document.createElement('button');
    stationBtn.textContent = tr('محطة راديو');   // مش محطة بنزين — دي محطة الراديو
    stationBtn.title = tr('محطة الراديو التالية');
    try { paintStation(opts.stationName ? opts.stationName() : ''); } catch (e) {}
    stationBtn.onclick = () => {
      const n = opts.onStation();
      if (n) { paintStation(n); if (radioBtn) paintRadio(n, true); }
    };
    sgrp.appendChild(markSec(stationBtn));
  }
  if (sgrp && opts.onPause) {
    const bp = document.createElement('button');
    bp.textContent = '☰';
    bp.style.marginTop = '6px';   // b737 (مينا): كان بينه وبين ⚙ ٦ بكسل — بقى ١٢
    bp.title = tr('وقفة وقايمة');
    bp.setAttribute('aria-label', tr('إيقاف مؤقت'));
    bp.onclick = () => { closePanel(); opts.onPause(); };
    (menuHost || sgrp).appendChild(bp);
  }
  // «؟» = شاشة الاختصارات، مفتوحة على طول من غير ما تعدي على الوقفة
  // شاشة الاختصارات كيبورد بس — على الموبايل ملهاش لازمة وكانت الزرار العايم تحت الخريطة
  if (sgrp && opts.onControls && window.innerWidth > 520) {
    const bq = document.createElement('button');
    bq.textContent = tr('؟');
    bq.title = tr('الاختصارات والتحكم');
    bq.setAttribute('aria-label', tr('الاختصارات'));
    bq.onclick = () => { closePanel(); opts.onControls(); };
    (menuHost || sgrp).appendChild(bq);
  }
  if (sgrp && opts.onChallenges) {
    const bc = document.createElement('button');
    bc.textContent = tr('تحديات');
    bc.onclick = () => opts.onChallenges();
    sgrp.appendChild(markSec(bc));
  }
  let raceBtnEl = null;
  if (sgrp && opts.onRace) {
    const br = document.createElement('button');
    br.textContent = isEn() ? 'Race' : 'سباق';   // b439: «سباق» كانت بتسرّب في الوضع الإنجليزي
    br.onclick = () => opts.onRace();
    sgrp.appendChild(markSec(br));
    raceBtnEl = br;
  }
  if (sgrp && opts.onGarage) {
    const bg = document.createElement('button');
    /* b1127 (الإدارة): الزرار كان اسمه «جراج» واللاعب بيدوّر على «المعرض» في القائمة.
       اللي بيفتحه هو المعرض الجديد، فالاسم بقى يطابق الوجهة. */
    bg.textContent = isEn() ? 'Showroom' : 'المعرض';
    bg.onclick = () => opts.onGarage();
    sgrp.appendChild(markSec(bg));
  }
  if (sgrp && opts.onStory) {
    const b = document.createElement('button');
    b.textContent = tr('القصة');
    b.onclick = () => opts.onStory();
    sgrp.appendChild(markSec(b));
  }
  const tods = [['morning', 'صباح'], ['noon', 'ظهر'], ['sunset', 'عصر'], ['dusk', 'غروب'], ['night', 'ليل']];
  const tButtons = {};
  for (const [k, label] of tods) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => opts.onTime(k);
    tgrp.appendChild(b); tButtons[k] = b;
  }
  // شريحة الساعة والجو: بتتحوّل لزر «حي» يرجّع دورة الوقت الطبيعية
  let wxChip = null;
  if (tgrp) {
    wxChip = document.createElement('button');
    wxChip.id = 'wxchip';
    wxChip.textContent = tr('حي');
    wxChip.onclick = () => { if (opts.onLive) opts.onLive(); };
    tgrp.appendChild(wxChip);
  }
  const WXAR = { clear: 'صافي', haze: 'غبار', rain: 'مطر', storm: 'عاصفة' };
  let lastWx = '';
  // تلميحات أول مرة: بتظهر مرة واحدة في عمر اللعبة وبتتخزن في localStorage
  const HKEY = 'ct4.hints';
  let hints = (() => { try { return JSON.parse(localStorage.getItem(HKEY) || '{}') || {}; } catch (e) { return {}; } })();
  // رسائل على شاشتين بنفس فكرة أولويات 3.1.0: خطر > تحذير > معلومة
  const TOASTS = [];
  const TPRI = { info: 0, success: 1, good: 1, warn: 2, danger: 3, combo: 2 };   // b379: 'good' كان مش موجود = أولوية صفر
  const TSTYLE = {
    warn: 'background:#2a1f0b;border:1px solid #FFC800;color:#FFD24A',
    danger: 'background:#2a0d0f;border:1px solid #E5484D;color:#ffc2c4',
    success: 'background:#0d2418;border:1px solid #2ECC71;color:#a8f0c6',
    good: 'background:#0d2418;border:1px solid #2ECC71;color:#a8f0c6'
  };
  // على الموبايل التوست كان بيقع فوق الخريطة وفوق الأزرار. بقى تحت: فوق كلستر
  // الأزرار بسطر واحد، ومش بيلمس الخريطة ولا سهم الشمال
  const toastBase = () => {
    const jb = document.getElementById('job');
    const jr = jb ? jb.getBoundingClientRect() : null;
    const ct = document.getElementById('controls');
    const cr = ct ? ct.getBoundingClientRect() : null;
    const top = (jr && jr.height > 4) ? jr.top : (cr ? cr.top : window.innerHeight - 240);
    /* b517 (صوفيا/المالك): التوست كان ممكن يقعد فوق عدّاد السرعة لما كارت المشوار يكون فاضي
       و#controls واطي. بقى ليه أرضية: مش بينزل تحت حرف العدّاد + ١٠ بكسل أبدًا. */
    const sp = document.getElementById('speedo');
    const sr = sp ? sp.getBoundingClientRect() : null;
    const aboveSpeedo = (sr && sr.height > 4) ? Math.round(window.innerHeight - sr.top + 10) : 0;
    return Math.max(Math.round(window.innerHeight - top + 10), aboveSpeedo);
  };
  /* b358: موضع التوست كان بيتحسب مرة واحدة وقت إنشاء العنصر وبيفضل ثابت بعد كده.
     أي تغيير في سطر المشوار أو دوران الشاشة كان يسيبه في مكانه القديم. بقى بيتحسب
     من جديد مع كل توست ومع كل resize. */
  /* b694 (مينا/المالك): في الأفقي (٨٤٤×٣٩٠) التوست كان بيقعد bottom:250px فيركب على
     بانر «وقّف جوّه الحلقة» (y=123) — النصين مش مقروءين. الشاشات القصيرة بقت تأخد
     مسار الموبايل: فوق في النص، تحت الشريط العلوي ومش على سطر المهمة. */
  const isShort = () => (window.innerHeight || 0) <= 430;
  const repositionToasts = () => {
    try {
      for (let i = 0; i < TOASTS.length; i++) {
        const el = TOASTS[i] && TOASTS[i].el; if (!el) continue;
        if (isShort()) {
          el.style.left = '50%'; el.style.right = 'auto'; el.style.maxWidth = '52vw';
          el.style.transform = 'translateX(-50%)'; el.style.bottom = 'auto';
          el.style.top = (4 + i * 38) + 'px';
        } else if (window.innerWidth <= 520) {
          el.style.left = '10px'; el.style.right = '10px'; el.style.maxWidth = 'none';
          el.style.transform = 'none'; el.style.bottom = 'auto';
          el.style.top = (toastTopBase() + i * 44) + 'px';
        } else {
          el.style.left = '50%'; el.style.right = 'auto'; el.style.maxWidth = '84vw';
          el.style.transform = 'translateX(-50%)'; el.style.top = 'auto';
          el.style.bottom = (250 + i * 54) + 'px';
        }
      }
    } catch (e) {}
  };
  /* b673 (المالك): على الموبايل التوست كان قاعد في نص الشاشة تحت، وبيمرّ فوق الرصيف
     والعربية اللي قدام اللاعب — عنصر ثابت بيغطي مجال الرؤية في لعبة سواقة. بقى شريط
     فوق تحت الميني‑ماب على طول، ومش بينزل تحت نص الشاشة أبدًا. */
  const toastTopBase = () => {
    const H = window.innerHeight || 0;
    const mp = document.getElementById('ct4map');
    const mr = mp ? mp.getBoundingClientRect() : null;
    let under = (mr && mr.height > 4 && mr.width > 4) ? Math.round(mr.bottom + 8) : 8;
    /* b674: سطر المهمة بقى فوق تحت الميني-ماب، فالتوست لازم يقعد تحته مش فوقه */
    const jb = document.getElementById('job');
    const jr = jb ? jb.getBoundingClientRect() : null;
    if (jr && jr.height > 4 && jr.bottom > 0 && jr.bottom < H * 0.6) under = Math.max(under, Math.round(jr.bottom + 6));
    return Math.max(8, Math.min(under, Math.round(H * 0.5)));
  };
  const toastPos = (slot) => isShort()
    ? 'position:fixed;left:50%;transform:translateX(-50%);top:' + (4 + slot * 38) + 'px;bottom:auto;max-width:52vw;'
    : ((window.innerWidth <= 520)
      ? 'position:fixed;left:10px;right:10px;top:' + (toastTopBase() + slot * 44) + 'px;bottom:auto;max-width:none;'
      : 'position:fixed;left:50%;transform:translateX(-50%);bottom:' + (250 + slot * 54) + 'px;max-width:84vw;');
  /* b309: أعلى كلستر الدواسات المقاس فعليًا، منشور على :root باسم --padTop.
     قبل كده الـCSS في الرأسي كان بيحط bottom ثابت (172 للتوست و236 للسطر) — أي
     زرار جديد أو مقاس أكبر أو نص بيلف سطرين كان بيخلّيهم يقعوا فوق الدواسات.
     دلوقتي الاتنين محسوبين من القياس، فالعلاقة بينهم وبين الأزرار ثابتة مهما اتغير. */
  let padTopPx = -1;
  function syncPadTop() {
    const ct = document.getElementById('controls');
    if (!ct) return;
    const cr = ct.getBoundingClientRect();
    // وضع الإيماءات بيخفي الدواسات فالكلستر بيرجع ارتفاعه صفر — لو حسبنا عليه
    // التوست وسطر المهمة بينزلوا تحت فوق العدّاد. بنرجّع المتغير للـfallback بتاع
    // الـCSS بدل ما نسيب آخر قياس، عشان لو اللاعب بدّل من «أزرار» لإيماءات في نفس
    // الجلسة ما يفضلش مربوط بمكان الدواسات القديم.
    if (cr.height < 8) {
      if (padTopPx !== -1) {
        padTopPx = -1;
        try { const r = document.documentElement.style; r.removeProperty('--padTop'); r.removeProperty('--padBottom'); } catch (e) {}
      }
      return;
    }
    const t = Math.round(cr.top);
    if (!t || Math.abs(t - padTopPx) < 1) return;
    padTopPx = t;
    try {
      const r = document.documentElement.style;
      r.setProperty('--padTop', t + 'px');
      // المسافة من أعلى الكلستر لأسفل الشاشة — هي اللي الـCSS بيبني عليها، من غير 100vh
      r.setProperty('--padBottom', Math.round((window.innerHeight || 0) - t) + 'px');
    } catch (e) {}
  }
  try { syncPadTop(); } catch (e) {}
  try { window.addEventListener('resize', syncPadTop); window.addEventListener('orientationchange', syncPadTop); } catch (e) {}
  try { window.addEventListener('resize', () => { syncPadTop(); repositionToasts(); }); } catch (e) {}
  const toastLook = () => (isShort() || window.innerWidth <= 520)
    ? 'padding:8px 12px;border-radius:10px;font-size:12.5px;font-weight:700;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.25;'
    : 'padding:10px 16px;border-radius:10px;font-size:14px;font-weight:700;text-align:center;';
  // البادج ميقعدش على الخريطة الكبيرة: بنقيس مستطيل #ct4map ونبعّده عنه
  function placePausedChip(el) {
    const W = window.innerWidth || 0, H = window.innerHeight || 0;
    // مكان ثابت فاضي: شمال بانل الزباين، تحت أسماء الشارع وفوق أزرار التحكم
    el.style.transform = 'translateX(-50%)';
    el.style.left = '30%';
    el.style.top = '34%';
    el.style.bottom = 'auto';
    const mapEl = document.getElementById('ct4map');
    if (!mapEl) return;
    const mr = mapEl.getBoundingClientRect();
    if (!(mr.width > 4 && mr.height > 4)) return;
    const cr = el.getBoundingClientRect();
    const overlaps = !(cr.right < mr.left || cr.left > mr.right || cr.bottom < mr.top || cr.top > mr.bottom);
    if (!overlaps) return;
    const h = cr.height || 40, w = cr.width || 110;
    const put = (l, t) => { el.style.transform = 'none'; el.style.left = Math.round(l) + 'px'; el.style.top = Math.round(t) + 'px'; };
    el.style.bottom = 'auto';
    if (mr.top - h - 10 >= 8) return put((W - w) / 2, mr.top - h - 10);
    if (mr.bottom + h + 10 <= H - 8) return put((W - w) / 2, mr.bottom + 10);
    if (mr.left - w - 10 >= 8) return put(mr.left - w - 10, mr.top + 10);
    if (mr.right + w + 10 <= W - 8) return put(mr.right + 10, mr.top + 10);
    put((W - w) / 2, H - h - 12);
  }

  function toastUp(on) { try { document.body.classList.toggle('toastup', !!on); } catch (e) {} }
  function anyToast() { const n = performance.now(); return TOASTS.some((s) => s.until > n); }
  function showToast(txt, ms, type, group, onTap) {
    txt = tLine(txt);   // شبكة أمان: أي نص ديناميكي بيتترجم قبل العرض
    // كارت نتيجة المشوار فوق كل حاجة: توست فوقه بيبقى نصوص متراكبة على بعض
    const intro = document.getElementById('intro');
    if (cardEl || (intro && !intro.hidden)) return false;   // b445: بنقول للمتصل إن التوست مظهرش
    /* b408: كارت نتيجة السباق فوق الكل — التوست كان بيترسم فوق زرار «العب تاني»
       و«ارجع للسواقة» ويغطي نصهم (مينا). أي توست وقت النتيجة بيتشال. */
    const raceEl = document.getElementById('race');
    if (raceEl && !raceEl.hidden) {
      const acts = raceEl.querySelector('.race-actions');
      if (acts && !acts.hidden) return false;
    }
    const now = performance.now();
    // نفس النص ظاهر خلاص؟ بنمدد وقته بدل ما نضيف توست تاني — الضغط المتكرر
    // على «شارك» كان بيطلع توستين متطابقين فوق بعض
    for (const s of TOASTS) {
      // نفس النص = نفس التوست مهما كان الـgroup: نفس السطر كان بيطلع مرتين فوق بعض
      // لما مصدرين مختلفين (الاقتصاد والـHUD) بيقولوا نفس الكلام
      // b309: كان بيرجع قبل toastUp(true) — فلو الكلاس اتشال بتايمر توست قديم،
      // التوست بيفضل ظاهر والكلاس مش راجع، وأي قاعدة مبنية عليه (تلميح ▲) تفضل مكسورة
      if (s.until > now && s.el.textContent === txt) { s.until = now + ms; toastUp(true); return true; }
      /* b1168 (فريق المدينة ٢/الإدارة): نفس الـgroup = نفس التوست. «المحطة التالية» بسرعة
         كان بيطلّع توستين، والقديم بيفضل شايل اسم محطة قديم، لأن النص بيتغيّر كل ضغطة
         فشرط «النص متطابق» مابيمسكش. */
      if (group && s.until > now && s.group === group) {
        s.el.textContent = txt;
        s.el.style.opacity = '1';
        s.until = now + ms;
        toastUp(true);
        try { repositionToasts(); } catch (e) {}
        return true;
      }
    }
    if (!TOASTS.length) {
      for (let i = 0; i < 2; i++) {
        const el = document.createElement('div');
        if (i === 0) el.id = 'ct4toast';
        el.style.cssText = toastPos(i) + toastLook() +
          'z-index:9999;font-feature-settings:"locl" 0;' +
          'box-shadow:0 6px 22px rgba(0,0,0,.45);opacity:0;transition:opacity .25s;pointer-events:none;direction:inherit';
        document.body.appendChild(el);
        TOASTS.push({ el, until: 0, pri: -1, timer: 0 });
      }
    }
    repositionToasts();
    const pri = TPRI[type] || 0;
    const busy = (s) => s.until > now;
    let slot = 0;
    if (busy(TOASTS[0]) && busy(TOASTS[1])) {
      slot = TOASTS[0].pri <= TOASTS[1].pri ? 0 : 1;
      // سطر التعليق (الحافة/التعليق) لازم يوصل حتى لو فيه توست خبطة: بياخد الخانة
      // التانية بدل ما يتشال، لأن لحظة الخبطة هي بالظبط لحظة ما اللاعب بيتعلق.
      if (group === 'kerb') slot = TOASTS[0].pri >= TOASTS[1].pri ? 1 : 0;
      else if (pri < TOASTS[slot].pri) return false;
    } else if (busy(TOASTS[0])) slot = 1;
    const s = TOASTS[slot];
    s.group=group;
    s.el.textContent = txt;
    // b321: توست بيوعد بحاجة لازم يوصّل لها — الضغط بيفتح الشاشة المطلوبة
    // ممنوع try/catch حول مستمع ضغط: الإيرور هنا هو الباج
    s.el.onclick = onTap ? () => { onTap(); } : null;
    s.el.style.pointerEvents = onTap ? 'auto' : 'none';
    s.el.style.cursor = onTap ? 'pointer' : 'default';
    s.el.style.cssText = toastPos(slot) + toastLook() +
      'z-index:9999;font-feature-settings:"locl" 0;' +
      /* b703: cssText ده كان بيرجّع pointer-events:none ويكلّي اللي فوقه — فكل توست
         فيه onTap كان مش بيتداس. القيمة بقت حسب onTap. */
      'box-shadow:0 6px 22px rgba(0,0,0,.45);transition:opacity .25s;pointer-events:' + (onTap ? 'auto' : 'none') + ';cursor:' + (onTap ? 'pointer' : 'default') + ';direction:inherit;' +
      /* b445: نص طويل (زي نتيجة تحدي: «الاسم · الزمن · ميدالية · مبلغ») كان بيتقصّر
         بـ«…». بقى بيلف سطرين بدل ما يتقطع. */
      (txt.length > 44 ? 'white-space:normal;overflow:visible;text-overflow:clip;' : '') +
      (TSTYLE[type] || 'background:rgba(8,16,24,.92);border:1px solid rgba(120,190,255,.28);color:#eaf2ff');
    s.el.style.opacity = '1';
    s.until = now + (ms || 3600);
    s.pri = pri;
    clearTimeout(s.timer);
    s.timer = setTimeout(() => { s.el.style.opacity = '0'; s.until = 0; s.pri = -1; toastUp(anyToast()); }, ms || 3600);
    toastUp(true);
    return true;
  }
  const setActive = (obj, key) => { for (const k in obj) obj[k].classList.toggle('act', k === key); };
  let lastKmh = -1;
  let lastStreet = '';
  let lastTaxi = null;   // b409: آخر عربية شافها الـHUD — محتاجينها لإعادة رسم كارت الموقع وقت تغيير اللغة
  let lastNow = 0;
  let padTick = 0;
  // ---------- كارت نتيجة المشوار + مشاركته كصورة ----------
  let tripViols = 0;
  let tripKinds = {};
  const GRADE_COL = { A: '#FFD24A', B: '#C7D1D8', C: '#C98A4B', D: '#7A868C', F: '#E5484D' };
  const PRAISE = { A: 'عاش يا كابتن!', B: 'تمام، كمل كده', C: 'مقبول، خد بالك', D: 'الراكب مش مبسوط', F: 'خسارة، حاول تاني' };
  let cardEl = null, cardTimer = 0;

  function buildCardCanvas(r) {
    const cv = document.createElement('canvas'); cv.width = 720; cv.height = 720;
    const g = cv.getContext('2d');
    if (!g) return null;
    g.direction = 'rtl'; g.textAlign = 'center';
    g.fillStyle = '#06141A'; g.fillRect(0, 0, 720, 720);
    g.fillStyle = 'rgba(255,200,0,.10)';
    for (let i = 0; i < 9; i++) g.fillRect(0, 150 + i * 58, 720, 2);
    g.fillStyle = '#FFC800'; g.font = '700 38px system-ui,Tahoma'; g.fillText(tr('تاكسي القاهرة'), 360, 92);
    g.fillStyle = '#5E6F77'; g.font = '400 22px system-ui,Tahoma'; g.fillText('CAIRO TAXI', 360, 128);
    g.fillStyle = GRADE_COL[r.grade] || '#fff'; g.font = '900 200px system-ui,Tahoma';
    g.fillText(r.grade, 360, 350);
    g.fillStyle = '#2ECC71'; g.font = '800 58px system-ui,Tahoma'; g.direction = 'ltr';
    g.fillText('+' + money(r.total), 360, 452); g.direction = 'rtl';
    g.fillStyle = '#9DB2BA'; g.font = '400 27px system-ui,Tahoma';
    g.fillText(isEn() ? (r.meters + ' m · ' + r.secs + ' sec · ' + (r.viols ? violWord(r.viols) : 'no violations')) : (r.meters + tr(' متر · ') + r.secs + tr(' ثانية · ') + (r.viols ? violWord(r.viols) : tr('من غير مخالفات'))), 360, 516);
    g.fillStyle = '#FFC800'; g.font = '700 26px system-ui,Tahoma'; g.fillText(PRAISE[r.grade] || '', 360, 566);
    g.fillStyle = '#5E6F77'; g.font = '400 22px system-ui,Tahoma'; g.fillText('Cairo Taxi 4.0', 360, 654);
    return cv;
  }

  function shareCard(r) {
    const cv = buildCardCanvas(r);
    const btn = cardEl ? cardEl.querySelector('#ct4cardShare') : null;
    const note = (txt, col) => {
      if (!btn) return;
      btn.textContent = txt;
      if (col) btn.style.background = col;
    };
    if (!cv) { note(tr('مش قادر أجهّز الصورة'), '#E5484D'); return; }
    note(tr('بجهّز الصورة…'), '#E8C24E');
    const done = (blob) => {
      if (!blob) { note(tr('مش قادر أجهّز الصورة — جرّب تاني'), '#E5484D'); return; }
      const f = new File([blob], 'cairo-taxi.png', { type: 'image/png' });
      // موبايل: شيت المشاركة الأصلية
      if (navigator.canShare && navigator.canShare({ files: [f] })) {
        note(tr('اختار تطبيق المشاركة…'), '#E8C24E');
        navigator.share({ files: [f], title: 'نتيجة المشوار' })
          .then(() => { note(tr('اتشاركت ✓'), '#2ECC71'); showToast(tr('صورة النتيجة اتبعتت — شاركها مع أصحابك'), 3600, 'ok'); })
          .catch(() => { note(tr('شارك النتيجة'), '#FFC800'); showToast(tr('الصورة جاهزة — دوس «شارك النتيجة» تاني'), 3600, 'warn'); });
        return;
      }
      // كمبيوتر: معاينة الصورة في الكارت + تنزيل + رسالة تأكيد
      const url = URL.createObjectURL(blob);
      if (cardEl && !cardEl.querySelector('#ct4cardPrev')) {
        const img = document.createElement('img');
        img.id = 'ct4cardPrev';
        img.alt = tr('صورة النتيجة');
        img.src = url;
        img.style.cssText = 'display:block;width:132px;height:132px;margin:12px auto 0;border-radius:12px;border:1px solid rgba(255,200,0,.35);background:#06141A';
        const host = btn && btn.parentNode ? btn.parentNode : cardEl;
        if (host) host.insertBefore(img, btn);
      }
      const a = document.createElement('a');
      a.href = url; a.download = 'cairo-taxi.png';
      document.body.appendChild(a); a.click(); a.remove();
      note(tr('اتنزّلت الصورة ✓'), '#2ECC71');
      showToast('صورة النتيجة اتنزّلت — تقدر تبعتها لأصحابك', 4200, 'ok');
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 300000);
    };
    if (cv.toBlob) cv.toBlob(done, 'image/png'); else done(null);
  }

  // «3 مخالفات» بدل رقم سايب: العربي بيتكلم كده
  function violWord(n) {
    /* b441: الكلمة كانت عربي متجمّد، فكارت نتيجة المشوار الإنجليزي كان بيطلع
       «3 مخالفات» وسط نص إنجليزي. */
    if (isEn()) return n + (n === 1 ? ' violation' : ' violations');
    if (n === 1) return 'مخالفة واحدة';
    if (n === 2) return 'مخالفتين';
    if (n >= 3 && n <= 10) return n + ' مخالفات';
    return n + ' مخالفة';
  }

  function tripResult(r) {
    /* b1127 (الإدارة): «الوقت 150 ثانية» كان رقم ملخبط. بقى ساعة مقروءة 2:30 (د:ث). */
    const clock = (s) => { const v = Math.max(0, Math.round(Number(s) || 0)); const m = Math.floor(v / 60); const ss = v % 60; return m + ':' + (ss < 10 ? '0' : '') + ss; };
    for (const slot of TOASTS) {
      clearTimeout(slot.timer); slot.until = 0; slot.pri = -1;
      slot.el.style.opacity = '0';
    }
    toastUp(false);
    if (cardEl) { cardEl.remove(); cardEl = null; }
    const row = (a, b) => '<div style="display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,.07);font-size:15px"><span style="color:#9DB2BA">' + a + '</span><b style="color:#eaf2f5">' + b + '</b></div>';
    cardEl = document.createElement('div');
    cardEl.id = 'ct4card';
    cardEl.style.cssText = 'position:fixed;inset:0;z-index:60;background:rgba(4,12,18,.22);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,Tahoma,sans-serif';
    cardEl.dir = isEn() ? 'ltr' : 'rtl';
    cardEl.innerHTML = '<div style="width:min(340px,90vw);max-height:86vh;overflow-y:auto;background:#0b1a22;border:1px solid rgba(255,200,0,.28);border-radius:18px;padding:18px;text-align:center;color:#eaf2f5;box-shadow:0 18px 50px rgba(0,0,0,.5)">' +
      '<div style="font-size:13px;letter-spacing:.14em;color:#5E6F77">نتيجة المشوار</div>' +
      '<div style="font-size:66px;font-weight:900;line-height:1.05;color:' + (GRADE_COL[r.grade] || '#fff') + '">' + r.grade + '</div>' +
      '<div style="font-size:30px;font-weight:800;color:' + (r.reason ? '#E5484D' : '#2ECC71') + ';margin-top:2px"><span id="ct4cardTotal" style="direction:ltr;unicode-bidi:isolate;display:inline-block">+' + money(r.total) + '</span></div>' +
      /* b527 (المالك): سطر المعادلة — اللاعب كان بيشوف ٣٢ في العداد ويقبض ٤١ ويفتكرها باج.
         «أجرة ٣٢ + بقشيش ٩ = ٤١» بتحل اللبس من غير ما نلمس العداد وهو ماشي. */
      (function () {
        if (r.reason) return '';
        const fareN = Math.round(r.base != null ? r.base : r.fare) || 0;
        const tipN = Math.round(r.tip) || 0;
        const comboN = Math.round(r.combo) || 0;
        if (tipN <= 0 && comboN <= 0) return '';
        const J = isEn() ? ' EGP' : ' ج.م';   // b1141: العملة بلغة الواجهة
        const eq = isEn()
          ? ('Fare ' + fareN + J + (tipN > 0 ? ' + tip ' + tipN : '') + (comboN > 0 ? ' + combo ' + comboN : '') + ' = ' + (fareN + tipN + comboN) + J)
          : ('أجرة ' + fareN + J + (tipN > 0 ? ' + بقشيش ' + tipN : '') + (comboN > 0 ? ' + كومبو ' + comboN : '') + ' = ' + (fareN + tipN + comboN) + J);
        return '<div style="font-size:13.5px;color:#9DB2BA;margin-top:-2px;direction:' + (isEn() ? 'ltr' : 'rtl') + '">' + eq + '</div>';
      })() +
      '<div style="font-size:14px;color:' + (r.reason ? '#FF9B9B' : '#9DB2BA') + ';margin:6px 0 12px">' + (r.reason || PRAISE[r.grade] || '') + '</div>' +
      /* b527: كان بيعرض ٣٠٫٣١ في الصف و«٣٠» في سطر المعادلة — رقم واحد لسطر واحد. */
      /* b1243: سطر المشوار من فين لفين — قبل الأجرة عشان يقرأ كقصة. */
      ((r.from || r.to) ? row(tr('المشوار'), '<span style="font-size:13.5px">' + (r.from || '—') + ' ← ' + (r.to || '—') + '</span>') : '') +
      row(tr('الأجرة'), money(Math.round(r.base != null ? r.base : r.fare))) +
      // مضاعف ×1 = مفيش تغيير، فمايتعرضش سطر خالص: كان بيطلع «EGP 0.36-» جنب «×1»
      ((r.mult && r.mult !== 1 && r.bonus) ? row(tr('مضاعف') + ' ×' + r.mult, (r.bonus > 0 ? '+' : '') + money(r.bonus)) : '') +
      row(tr('البقشيش'), money(r.tip)) + (r.combo ? row(tr('مكافأة كومبو'), '<bdi dir="ltr">' + (r.combo > 0 ? '+' : '') + money(r.combo) + '</bdi>') : '') + row(tr('المسافة'), '<span dir="ltr" style="unicode-bidi:isolate">' + r.meters + ' ' + tr('م') + '</span>') +
      row(tr('وقت المشوار'), '<span dir="ltr" style="unicode-bidi:isolate">' + clock(r.secs) + '</span> <span style="font-size:11px;color:#8aa0a8">' + (isEn() ? 'min:sec' : 'د:ث') + '</span>') +
      '<div style="padding:7px 0;border-bottom:1px solid rgba(255,255,255,.07)">' +
        '<div style="display:flex;justify-content:space-between;gap:12px;font-size:15px">' +
          '<span style="color:#9DB2BA">المخالفات</span><b style="color:#eaf2f5">' + (r.viols ? violWord(r.viols) : 'ولا حاجة') + '</b>' +
        '</div>' +
        (r.violDetail ? '<div style="font-size:12.5px;color:#8aa0a8;margin-top:3px;text-align:right">' + r.violDetail + '</div>' : '') +
      '</div>' +
      '<button id="ct4cardShare" style="width:100%;margin-top:14px;padding:12px;border:0;border-radius:12px;background:#FFC800;color:#06141A;font-weight:800;font-size:16px;font-family:inherit">شارك النتيجة</button>' +
      '<button id="ct4cardClose" style="width:100%;margin-top:8px;padding:10px;border:1px solid rgba(255,255,255,.16);border-radius:12px;background:transparent;color:#9DB2BA;font-size:15px;font-family:inherit">مشوار جديد</button>' +
      '</div>';
    document.body.appendChild(cardEl);
    // الكارت بيتبني بعد startI18n — لازم يترجم هنا وإلا يفضل عربي في ?lang=en
    translateTree(cardEl, true);
    const sb = cardEl.querySelector('#ct4cardShare');
    if (sb) sb.onclick = () => shareCard(r);
    cgMidgame(true);   // CrazyGames: إعلان midgame بعد كارت النتيجة (الفاصل جوّه cg.js)
    const cb = cardEl.querySelector('#ct4cardClose');
    /* b480 (مينا): البانر كان بيفضل مفتوح أكتر من ٨٠ ثانية لحد ما اللاعب يقفله.
       رجعنا الإغلاق التلقائي (٦ ثواني زي b447)، والـ✕ فاضلة للي عايز يقفله بدرى. */
    const killCard = () => { if (cardEl) { cardEl.remove(); cardEl = null; } if (cardTimer) { clearTimeout(cardTimer); cardTimer = 0; } };
    if (cardTimer) { clearTimeout(cardTimer); cardTimer = 0; }
    cardTimer = setTimeout(killCard, 6000);
    if (cb) cb.onclick = killCard;
    return cardEl;
  }

  try {
    const qs0 = new URLSearchParams(__CT4_QA_BUILD__ && new URLSearchParams(location.search).get('qa')==='1' ? location.search : '');
    if (qs0.has('card')) {
      setTimeout(() => tripResult({ grade: 'B', fare: 84, tip: 21, total: 105, meters: 1240, secs: 96, viols: 3, violDetail: isEn() ? 'Checkpoint 2 · Bump 1' : 'لجنة 2 · خبطة 1' }), 900);
    }
    if (qs0.has('cardshare')) {
      setTimeout(() => {
        tripResult({ grade: 'B', fare: 84, tip: 21, total: 105, meters: 1240, secs: 96, viols: 1, violDetail: 'لجنة 1' });
        setTimeout(() => { const b = document.getElementById('ct4cardShare'); if (b) b.click(); }, 500);
      }, 900);
    }
    if (qs0.has('cardimg')) {
      setTimeout(() => {
        const cv = buildCardCanvas({ grade: 'A', fare: 84, tip: 21, total: 105, meters: 1240, secs: 96, viols: 0 });
        if (!cv) return;
        cv.style.cssText = 'position:fixed;left:8px;top:8px;width:300px;height:300px;z-index:99;border-radius:8px';
        document.body.appendChild(cv);
      }, 800);
    }
  } catch (e) {}

  // ---------- شريط المحطة: تعبئة/تصليح بزرار وبسعر مكتوب (مفيش خصم تلقائي) ----------
  let stBar = null, stFuelBtn = null, stRepairBtn = null, stHandlers = null, stFuelTxt = '', stRepTxt = '';
  function ensureStation() {
    if (stBar) return;
    stBar = document.createElement('div');
    stBar.id = 'ct4station';
    stBar.style.cssText = 'position:fixed;right:12px;bottom:104px;display:none;gap:8px;z-index:45;direction:rtl';
    const mk = (id) => {
      const b = document.createElement('button');
      b.id = id; b.type = 'button';
      b.style.cssText = 'background:#FFC800;color:#10202a;border:0;border-radius:14px;padding:11px 15px;' +
        'font:800 14px system-ui,Tahoma;box-shadow:0 8px 22px rgba(0,0,0,.45);display:none;touch-action:manipulation';
      // info جاي من economy بمفاتيح fuel/repair، والزرار اسمه stFuel/stRepair —
      // كان بيدوّر على stRepair جوه info فمكانش بيلاقي حاجة والضغط مبيعملش أي حاجة
      b.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        const fn = stHandlers && stHandlers[id === 'stRepair' ? 'repair' : 'refuel'];
        if (typeof fn === 'function') fn();
      });
      stBar.appendChild(b); return b;
    };
    stFuelBtn = mk('stFuel'); stRepairBtn = mk('stRepair');
    document.body.appendChild(stBar);
  }
  function stationBar(info) {
    ensureStation();
    if (!info) { stBar.style.display = 'none'; stHandlers = null; return; }
    stBar.style.display = 'flex';
    stHandlers = info;
    /* b454: لو المحطة بعيدة (٤٠–٦٠ متر) الصف بيبان بالمسافة والزرار مقفول */
    const f = info.far
      ? (tr('تعبئة') + ' · ' + num(info.dist) + (isEn() ? ' m' : ' م'))
      : (info.fuelCost > 0 ? (tr('تعبئة') + ' · ' + money(info.fuelCost)) : tr('تعبئة مجانية'));
    if (f !== stFuelTxt) { stFuelBtn.textContent = f; stFuelTxt = f; }
    stFuelBtn.style.display = info.fuel < 99.5 ? 'inline-block' : 'none';
    stFuelBtn.style.opacity = info.far ? '.55' : '1';
    stFuelBtn.style.pointerEvents = info.far ? 'none' : 'auto';
    /* b415: الزرار كان بيظهر بـ«٠ ج.م» جنب كلمة «أغلى» لما الضرر صغير جدًا والسعر
       بيتقرّب لصفر. النص والظهور بقوا من نفس الرقم المقرّب. */
    const rc = Math.max(0, Math.round(info.repairCost || 0));
    const r = (isEn() ? 'Quick fix · costs more' : 'تصليح سريع — أغلى') + ' · ' + money(rc);
    if (r !== stRepTxt) { stRepairBtn.textContent = r; stRepTxt = r; }
    stRepairBtn.style.display = (rc > 0 && !info.far) ? 'inline-block' : 'none';
  }

  /* b422 (مينا): اللاعب لازم يشوف فاضل له كام محاولة قبل ما يترفض، مش بعدها.
     الرقم بيتحدّث من race.js عند كل بداية/نهاية/خروج. */
  function setRaceAttempts(left, max) {
    if (!raceBtnEl) return;
    const base = isEn() ? 'Race' : 'سباق';   // b439: نفس التسريب في ليبل المحاولات
    if (typeof left !== 'number' || typeof max !== 'number') { raceBtnEl.textContent = base; return; }
    const dg = (v) => String(v);   /* b464: أرقام لاتينية في كل حاجة */
    raceBtnEl.textContent = base + ' · ' + tr('محاولة') + ' ' + dg(Math.min(max, Math.max(1, (left | 0) + 1))) + '/' + dg(max);
  }
  return {
    setRaceAttempts,
    tripResult, shareCard,
    // لوحة الزباين بتحسب «شاشة مفتوحة» برضه — كانت بترجّع false وهي ظاهرة على الشاشة
    panelOpen: () => !!((panel && !panel.hidden) || (paxEl && paxEl.classList.contains('on') && !paxCollapsed)),
    togglePanel: () => { if (panel && panel.hidden) openPanel(); else closePanel(); return !!(panel && !panel.hidden); },
    closePanel,
    cardOpen: () => !!cardEl,
    closeCard() { if (cardEl) { cardEl.remove(); cardEl = null; } },
    violTick(kind) {
      const k = kind || 'مخالفة';
      tripKinds[k] = (tripKinds[k] || 0) + 1;
      // الخبطة ليها عدّادها لوحده (bumpCount). كانت بتزوّد عدّاد المخالفات
      // فخبطة والعربية واقفة كانت بتتحسب مخالفة مرورية.
      if (k !== 'خبطة') tripViols++;
    },
    takeViols() { const v = tripViols; tripViols = 0; tripKinds = {}; return v; },
    peekViolsCount: () => tripViols,
    bumpCount: () => tripKinds['خبطة'] || 0,
    peekViols() {
      // المفاتيح جوّه العدّاد عربي (خبطة/مخالفة) عشان bumpCount يقراها،
      // لكن اللي بيتعرض في الكارت لازم يتبع لغة اللعبة
      /* b1127 (الإدارة): كان بيطلع «خبطة 4» — رقم من غير كلمة تدل عليه.
         بقى «الخبطات 4 · المخالفات 2»: كل رقم جنبه اسمه. */
      const label = (k) => (isEn() ? ({ 'خبطة': 'Bumps', 'مخالفة': 'Violations', 'لجنة': 'Checkpoints' }[k] || k)
                                  : ({ 'خبطة': 'الخبطات', 'مخالفة': 'المخالفات', 'لجنة': 'اللجان' }[k] || k));
      const parts = [];
      for (const k in tripKinds) parts.push(label(k) + ' ' + num(tripKinds[k], 'menu'));
      return parts.join(' · ');
    },
    setQuality(k) { setActive(qButtons, k); },
    station(info) { stationBar(info); },
    setJob(t, holdMs) {
      if (!jobEl) return;
      const str = String(t == null ? '' : t);
      if (jobClearTimer) { clearTimeout(jobClearTimer); jobClearTimer = 0; }
      if (str && holdMs > 0) armJobClear(holdMs);
      if (jobEl.dataset.jobText === str) return;
      jobEl.dataset.jobText = str;
      const i = str.lastIndexOf('\u00b7');
      const tail = i < 0 ? '' : str.slice(i + 1).trim();
      const valueTail = i >= 0 && (tail.length <= 8 || /^\d+(?:[.,]\d+)?\s*(?:m|km|sec|s|EGP|\u062c\.\u0645|\u062b|\u0645)$/i.test(tail));
      jobEl.classList.toggle('jwrap', !valueTail);
      jobEl.classList.toggle('jsplit', valueTail);   // مقسومة: العنوان سطر والمسافة سطر تحته
      // صندوق اللافتة نفسه هو اللي بيقص (max-height في dev.html) — نوسّعه وقت التقسيم
      const box = jobEl.parentElement;
      if (box) { box.style.maxHeight = valueTail ? 'none' : ''; box.style.overflow = valueTail ? 'visible' : ''; }
      if (!valueTail) { jobEl.textContent = str; return; }
      jobEl.innerHTML = '';
      const a = document.createElement('span'); a.className = 'jline';
      a.textContent = str.slice(0, i);   // بنسيب المسافة اللي قبل «·» مكانها
      const b = document.createElement('span'); b.className = 'jtail';
      b.textContent = '\u00b7 ' + str.slice(i + 1).replace(/^\s+/, '');
      jobEl.appendChild(a); jobEl.appendChild(b);
    },
    // لافتة الإيقاف: أي حالة paused لازم تبان على الشاشة، مش لاعب يلاقي العربية ميتة
    setPausedChip(on) {
      if (!pausedChip) {
        pausedChip = document.createElement('div');
        pausedChip.id = 'ct4paused';
        pausedChip.style.cssText = 'position:fixed;top:34%;left:30%;transform:translateX(-50%);z-index:58;background:rgba(8,14,22,.9);border:1px solid rgba(140,200,255,.4);border-radius:14px;padding:10px 18px;font:800 14px Cairo,system-ui,Tahoma;color:#dbeaff;display:none;pointer-events:none';
        document.body.appendChild(pausedChip);
      }
      pausedChip.textContent = isEn() ? '⏸ Paused' : '⏸ إيقاف مؤقت';
      // الخريطة الكبيرة مفتوحة = اللعبة واقفة واللاعب شايف الخريطة؛ البادج مش محتاج يبان ومش هيركب على التايمر
      if (on && document.body && document.body.classList.contains('mapbig')) { pausedChip.style.display = 'none'; return; }
      if (on) placePausedChip(pausedChip);
      pausedChip.style.display = on ? 'block' : 'none';
    },
    // حالة بانل الزباين + إغلاقه (Esc / سجل الطبقات)
    setPaxLock(v) { paxLocked = !!v; if (paxLocked) { paxCollapsed = true; if (paxEl) { paxEl.classList.remove('on'); paxSig = ''; } } },
    paxOpen() { return !!(paxEl && paxEl.classList.contains('on') && !paxCollapsed); },
    closePax() { paxCollapsed = true; paxSig = ''; if (paxEl) paxEl.classList.remove('on'); return true; },
    setAbandonTimer(sec,delivery=false,warn=false,pickup=false){
      if(sec===null){if(abandonEl)abandonEl.hidden=true;abandonKey=null;return;}
      const key=sec+':'+delivery+':'+warn;
      if(key===abandonKey)return;
      abandonKey=key;
      if(!abandonEl){
        abandonEl=document.createElement('div');abandonEl.id='ct4-abandon';abandonEl.dir=isEn()?'ltr':'rtl';
        abandonEl.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:max(176px,23vh);z-index:40;pointer-events:none;max-width:85vw;white-space:nowrap;padding:7px 12px;border-radius:9px;border:1px solid #ffb465;color:#fff4d9;background:#342017;font:800 14px system-ui,Tahoma,sans-serif;text-align:center';
        document.body.appendChild(abandonEl);
      }
      // أرقام لاتينية في الوضع الإنجليزي: كانت Intl('ar-EG') بتحوّل ٥٩ لـ٥٩ حتى في en،
      // والخط اللاتيني بيعرضها كـ«0v» فالنص بيتكسر.
      const n=String(sec);   // HUD: أرقام لاتينية دايمًا
      // التحذير كان بيتنادى بـsay() فبيتمسح في نفس الفريم بالرسالة اللي بعدها،
      // فماكانش بيظهر خالص. دلوقتي هو نفسه نص العدّاد اللي على الشاشة.
      /* b1127: فى مرحلة الالتقاط الراكب لسه بره العربية — «هينزل» غلط، الصح «هيمشى». */
      abandonEl.textContent=warn
        ? (isEn() ? (delivery?'Parcel cancels in ':'Passenger leaves in ') : (delivery?'الشحنة هتتلغي بعد ':(pickup?'الراكب هيمشي بعد ':'الراكب هينزل بعد ')))+n+(isEn()?' sec':' ث')
        : (isEn() ? (delivery?'Parcel waiting: ':'Passenger waiting: ') : (delivery?'الشحنة مستنية: ':'الراكب مستني: '))+n+(isEn()?' sec':' ث');
      abandonEl.style.font = warn ? '900 16px system-ui,Tahoma,sans-serif' : '800 14px system-ui,Tahoma,sans-serif';
      abandonEl.style.background=warn||sec<=5?'#771c20':'#342017';abandonEl.hidden=false;
    },
    // عدّاد وقت المشوار — عنصر DOM خفيف (صفر draw call)
    // بيتحدّث من deadline بمؤقّت مستقل، فمش بيتجمّد لو الرسم اتأخر أو اتوقف
    setTimer(sec) {
      try {
        if (!timerEl) {
          timerEl = document.createElement('div');
          timerEl.id = 'ct4timer';
          timerEl.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:104px;z-index:45;' +
            'padding:7px 16px;border-radius:999px;background:rgba(6,20,26,.72);border:1px solid rgba(255,255,255,.16);' +
            'color:#eaf2f5;font:800 17px system-ui,Tahoma,sans-serif;direction:ltr;letter-spacing:.5px;display:none';
          document.body.appendChild(timerEl);
        }
        if (sec == null) {
          timerEl.style.display = 'none';
          if (timerInt) { clearInterval(timerInt); timerInt = 0; }
          return;
        }
        timerDeadline = now() + Math.max(0, sec) * 1000;
        timerEl.style.display = 'block';
        paintTimer();
        /* b379: المؤقّت كان شغال والتاب مخفي (المتصفح بينزّله ١ هرتز) فالرقم ينزل طول
           الغياب، ولما ترجع jobs.update يعيد ضبط الـdeadline والشيب ينط لفوق. */
        if (!timerInt) timerInt = setInterval(() => { if (!document.hidden) paintTimer(); }, 250);
      } catch (e) {
        /* b1127 (الإدارة): الـcatch ده كان بيبلع أى خطأ فى المؤقّت — فالمؤقّت يختفى
           من الشاشة بصمت. أى حاجة اللاعب بيشوفها لازم تتحذّر فى الكونسول. */
        try { console.warn('[ct4] timer:', e); } catch (e2) {}
      }
    },
    setCash(n) { lastCash = n; if (cashEl) cashEl.textContent = money(n, 'hud'); },
    refreshLang() {
      lastStreet = '';
      lastWx = '';
      lastKmh = -1;
      paxSig = '';
      if (jobEl) jobEl.dataset.jobText = '';
      if (cashEl && lastCash != null) cashEl.textContent = money(lastCash, 'hud');
      /* b409: تغيير اللغة من الإعدادات والشاشة مفتوحة كان بيسيب كارت الموقع وشيب
         المشاوير بالعربي لحد ما اللاعب يقفل الشاشة (اللوب واقف وهي مفتوحة). */
      try {
        const tx = document.querySelector('#street .ar');
        if (tx && lastTaxi) {
          const p = lastTaxi.root.position;
          const s = streetAt(p.x, p.z);
          tx.textContent = isEn() ? s.en : s.ar;
          tx.dir = isEn() ? 'ltr' : 'rtl';
          lastStreet = s.id + (isEn() ? ':en' : ':ar');
        }
      } catch (e) {}
      try { paintPax(); } catch (e) {}
      try { paintMute(opts.muted ? !!opts.muted() : false); } catch (e) {}
    },
    setEco(o) {
      if (fuelBar) {
        const fv = Math.max(0, Math.min(100, o.fuel));
        fuelBar.style.width = fv + '%';
        fuelBar.parentNode.classList.toggle('low', fv < 20);
        /* b430: رقم النسبة جنب الاسم — العمود لوحده مش بيقول حاجة */
        /* b430: النسبة معزولة بـLRI/PDI — من غير كده «100%» بتتقري «%100» في العربي */
        if (fuelLbl) {
          /* b454: تحت ٢٥٪ بيقول أقرب محطة فين — ٣ محطات في مدينة كبيرة واللاعب تايه */
          /* b683 (المالك): مسافة المحطة مبتظهرش في الشيب لمدة ٤ ثواني بعد تحذير البنزين —
             تحذير واحد في أي لحظة. الاعتماد على وقت التحذير نفسه (fuelWarnAt) مش على حالة
             التوستات: التوست ممكن يتمدد أو يتلغى، وساعتها القاعدة القديمة كانت بتفشل. */
          const warnFresh = typeof o.fuelWarnAt === 'number' && (performance.now() - o.fuelWarnAt) < 4000;
          const low = fv < 25 && typeof o.stationDist === 'number' && o.stationDist >= 0 && !warnFresh;
          const nx = (isEn() ? 'Fuel ' : 'بنزين ') + '\u2066' + Math.round(fv) + '%\u2069' +
            (low ? ' · ' + (isEn() ? 'nearest ' + o.stationDist + ' m' : 'أقرب محطة ' + o.stationDist + ' م') : '');
          if (nx !== fuelTxt) { fuelTxt = nx; fuelLbl.textContent = nx; }
        }
      }
      if (dmgBar) {
        dmgBar.style.width = Math.max(0, Math.min(100, o.dmg * 100)) + '%';
        dmgBar.parentNode.classList.toggle('low', o.dmg > 0.6);
      }
      if (comboChip) {
        if (o.combo > 1) { comboChip.hidden = false; comboChip.textContent = (isEn() ? 'COMBO x' : tr('كومبو ×')) + o.combo; }
        else comboChip.hidden = true;
      }
    },
    setTime(k) { setActive(tButtons, k); if (wxChip) wxChip.classList.remove('act'); },
    hint(key, txt, ms, group) {
      if (hints[key]) return false;
      hints[key] = 1;
      try { localStorage.setItem(HKEY, JSON.stringify(hints)); } catch (e) {}
      showToast(txt, ms, undefined, group); return true;
    },
    toast(txt,ms,type,group,onTap){return showToast(txt,ms,type,group,onTap);},   // b702: onTap كان بيضيع — عرض «تحدي الزمن» مكانش بيتداس   // b445: بيرجّع هل ظهر فعلًا
    hideToastGroup(group){
      for(const s of TOASTS)if(s.group===group&&s.until){
        clearTimeout(s.timer);s.until=0;s.pri=-1;s.el.style.opacity='0';
      }
    },
    setGuide,
    setNav,
    setMuted(v) { paintMute(v); },
    setTurbo(meter, active) {
      if (!turbBar) return;
      const w = Math.round(Math.max(0, Math.min(1, meter)) * 100);
      if (w !== turboW) {
        turbBar.style.width = w + '%'; turboW = w;
        if (turbLbl) { const nx = (isEn() ? 'Nitro ' : 'نيترو ') + '\u2066' + w + '%\u2069'; if (nx !== turbTxt) { turbTxt = nx; turbLbl.textContent = nx; } }
      }
      const box = turbBar.parentNode;
      if (box && box.classList.contains('on') !== !!active) box.classList.toggle('on', !!active);
    },
    // تحذير متكرر بفترة تهدئة: بيتكرر لو الحالة لسه موجودة، مش مرة واحدة في العمر زي التلميح
    warn(key, txt, cdMs, type, onTap) {
      // b407: توست مش هيتعرض (شاشة البداية أو كارت النتيجة فوقه) مايستهلكش التهدئة —
      // كان تحذير البنزين بيضيع خالص لو اللاعب فتح اللعبة والتانك تحت ٢٢٪.
      const introEl = document.getElementById('intro');
      if (cardEl || (introEl && !introEl.hidden)) return false;
      const now = performance.now();
      if (warnAt[key] && now - warnAt[key] < (cdMs || 10000)) return false;
      warnAt[key] = now;
      showToast(txt, 3000, type || 'warn', undefined, onTap);
      return true;
    },
    setRadio(name, on) { paintRadio(name, on); },
    /* b1127 (الإدارة): سهم اتجاه الخروج من الحشر — بيتعرض ٣٫٥ ث بلون تحذيرى. */
    setWallArrow(dirRad, secs) {
      wallDir = (typeof dirRad === 'number' && isFinite(dirRad)) ? dirRad : 0;
      wallUntil = performance.now() + (secs || 3.5) * 1000;
      const el = ensureNav();
      navShow = true;
      el.classList.add('on');
    },
    /* b1127 (الإدارة): زرار «محطة الراديو» كان نصّه ثابت للأبد، فالضغط عليه مالوش أى
       أثر مرئى غير tooltip. بقى نصّه هو اسم المحطة الحالية. */
    setStationLabel(name) {
      if (!stationBtn) return;
      /* b1127: النصوص الجديدة بالإنجليزى مكتوبة إنجليزى سليم، مش عربى متحوّل. */
      stationBtn.textContent = name
        ? ((isEn() ? 'Radio · ' : tr('محطة راديو · ')) + name)
        : (isEn() ? 'Radio station' : tr('محطة راديو'));
      stationBtn.title = name
        ? ((isEn() ? 'Next station: ' : tr('المحطة الجاية: ')) + name)
        : (isEn() ? 'Next radio station' : tr('محطة الراديو التالية'));
    },
    setWeather(w) {
      if (!wxChip || !w) return;
      const hh = Math.floor(w.hour), mm = Math.floor((w.hour - hh) * 60);
      const txt = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm + ' · ' + tr(WXAR[w.kind] || 'صافي');
      if (txt !== lastWx) { wxChip.textContent = txt; lastWx = txt; }
      wxChip.classList.toggle('act', w.mode === 'live');
    },
    update(dt, taxi, engine) {
      lastTaxi = taxi;
      // عدّاد الـFPS اتشال من اللعبة — بنحتاج بس دلتا الوقت الحقيقي لتحديث سطر الزباين
      const nowMs = performance.now();
      if (!lastNow) lastNow = nowMs;
      const delta = (nowMs - lastNow) / 1000;
      lastNow = nowMs;
      if ((padTick = (padTick + 1) % 12) === 0) syncPadTop();
      const kv = Math.round(Math.abs(taxi.speed) * 3.6);
      curKmh = kv;
      if (kv !== lastKmh) { lastKmh = kv; kmh.textContent = kv; }
      const s = streetAt(taxi.root.position.x, taxi.root.position.z);
      const streetKey = s.id + (isEn() ? ':en' : ':ar');
      if (streetKey !== lastStreet) {
        lastStreet = streetKey;
        streetAr.textContent = isEn() ? s.en : s.ar;
        streetAr.dir = isEn() ? 'ltr' : 'rtl';
        streetEn.hidden = true;
      }
      paxAcc += delta;
      if (paxAcc > 0.6) { paxAcc = 0; paintPax(); }
    }
  };
}
