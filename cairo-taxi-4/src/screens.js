// الشاشات: إيقاف مؤقت + إعدادات + تحكم + عن اللعبة + تصدير/استيراد الحفظ (من 3.1.0: ui.js)
// شاشة «التحكم» بتتبني من خريطة المفاتيح نفسها (input.js) — مش ممكن تعرض اختصار مش مربوط
import { keyHelp } from './input.js';
import { translateTree, t, getLang, setLang } from './i18n.js';
/* b363: مفاتيح الحفظ على بادئتين — القديمة `cairo-taxi4.` (الصوت/التحديات/الجراج/المحفظة/أفضل زمن/الحكاية)
   والجديدة `ct4.` (الميتا/الاقتصاد/التربس/الإعدادات). التصدير كان بياخد القديمة بس،
   فالباك أب كان بيطلع أفضل زمن وبس والاستيراد بيرجّع اللاعب صفر فلوس وعربيات. */
const SAVE_PREFIXES = ['cairo-taxi4.', 'ct4'];   // 'ct4' بدون نقطة كمان: فيه مفتاح اسمه ct4intro

const isSaveKey = (k) => SAVE_PREFIXES.some((p) => String(k).startsWith(p));

export function createScreens(opts) {
  const box = document.getElementById('screen');
  const body = box && box.querySelector('.sbody');
  /* b457: كل ضغطة كتم/راديو/طريقة تحكم كانت بتعيد بناء الصفحة وترجّع السكرول لفوق */
  let lastScroll = 0, lastName = '';
  if (body) {
    body.addEventListener('scroll', (e) => {
      const sc = e.target;
      if (sc && sc.classList && sc.classList.contains('sscroll')) lastScroll = sc.scrollTop;
    }, true);
    new MutationObserver(() => {
      const sc = body.querySelector('.sscroll');
      if (sc && lastScroll > 0 && Math.abs(sc.scrollTop - lastScroll) > 2) sc.scrollTop = lastScroll;
    }).observe(body, { childList: true });
  }
  let open = null;      // الشاشة المفتوحة دلوقتي
  let clearArmed = 0;   // وقت تسليح زرار مسح الحفظ
  let parent = null;    // الشاشة اللي رجعنا منها (null = اتفتحت من اللعب على طول)

  function keys() {
    try { return Object.keys(localStorage).filter(isSaveKey); } catch (e) { return []; }
  }

  function exportSave() {
    const data = { v: 1, at: new Date().toISOString(), keys: {} };
    for (const k of keys()) data.keys[k] = localStorage.getItem(k);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'cairo-taxi-4-save.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  function importSave(file) {
    const fr = new FileReader();
    fr.onload = () => {
      try {
        const d = JSON.parse(String(fr.result));
        if (!d || !d.keys) throw new Error('bad');
        for (const k in d.keys) if (isSaveKey(k)) localStorage.setItem(k, d.keys[k]);
        location.reload();
      } catch (e) {
        alert('الملف مش صالح');
      }
    };
    fr.readAsText(file);
  }

  function volRow(kind, label) {
    const v = (opts.audio ? opts.audio.state()[kind] : 0.8);
    return '<div class="srow"><b>' + label + '</b><input type="range" min="0" max="1" step="0.05" value="' + v + '" data-vol="' + kind + '"></div>';
  }

  function aud() { return opts.audio ? opts.audio.state() : null; }

  // زراير اللعب اللي بقت جوّه قايمة الوقفة (كانت على الشريط العلوي وبقت صغيرة أوي على الموبايل)
  function playRows() {
    /* b441: الليبلز كانت عربي متجمّد وبتترجم بالـDOM بعد الرسم. أي ليبل متجمّع
       («سباق» + «· attempt 1/3») ماكانش بيطابق مفتاح في القاموس فيفضل عربي في
       الوضع الإنجليزي. القاعدة دلوقتي: كل جزء يتترجم قبل ما يتجمّع. */
    const out = [];
    /* b1141 (الإدارة): اسم واحد للحاجة الواحدة — الزرار بيفتح المعرض، فاسمه المعرض. */
    if (opts.onGarage) out.push(['garage', t('المعرض')]);
    if (opts.onChallenges) out.push(['chals', t('التحديات')]);
    // «التحديات» بقت تفتح شاشة التحدي اليومي، فالـ٦ تحديات الزمنية محتاجة مدخلها الخاص
    if (opts.onTrials) out.push(['trials', t('تحديات الزمن')]);
    if (opts.challengeActive?.()) out.push(['cancelChallenge', getLang() === 'en' ? 'Cancel challenge' : 'إلغاء التحدي']);
    if (opts.onRace) out.push(['race', t('سباق') + (opts.raceAttempts ? (opts.raceAttempts() || '') : '')]);   // b422: محاولة ١/٣
    if (opts.onStory) out.push(['story', t('القصة')]);
    const s = aud();
    if (opts.onMute) out.push(['mute', s && s.mute ? t('الصوت: مقفول') : t('الصوت: شغال')]);
    if (opts.onRadio) out.push(['radio', s && s.radioOn ? t('الراديو: شغال') : t('الراديو: مقفول')]);
    /* b1127 (الإدارة/مينا): الصف كان بيقول «المحطة التالية» وبس، فالضغط عليه بيغيّر
       محطة الراديو ومافيش حاجة على الشاشة بتقول إيه المحطة. بقى اسم المحطة الحالية
       جزء من نص الصف نفسه، والصف بيتعاد رسمه بعد كل ضغطة (render('pause') تحت). */
    if (opts.onStation) out.push(['station', t('المحطة التالية') + (opts.stationName && opts.stationName() ? ' · ' + opts.stationName() : '')]);
    return out;
  }

  function render(name, from) {
    if (!body) return;
    if (name !== lastName) { lastScroll = 0; lastName = name; }
    parent = from === undefined ? null : from;
    body.classList.remove('sfoot');   // وضع «محتوى بيسكرول + زرار ثابت» للتحكم بس
    if (name === 'pause') {
      const extra = playRows().map(([act, label]) => '<button class="sbtn" data-act="' + act + '">' + label + '</button>').join('');
      body.innerHTML = '<div class="shead"><div class="stitle">' + t('إيقاف مؤقت') + '</div>' +
        '<button class="sclose" data-act="resume" aria-label="' + t('إغلاق') + '">×</button></div>' +
        '<button class="sbtn primary" data-act="resume">' + t('كمّل') + '</button>' +
        '<button class="sbtn" data-act="controls">' + t('التحكم') + '</button>' +
        '<button class="sbtn" data-act="settings">' + t('الإعدادات') + '</button>' +
        /* b875 (مينا): «استعادة العربية» ما تظهرش في قايمة الإيقاف جوّه السباق. */
        (opts.inRace && opts.inRace() ? '' : '<button class="sbtn" data-act="rescue">' + t('استعادة العربية') + '</button>') +
        '<button class="sbtn" data-act="lobby">' + t('القائمة الرئيسية') + '</button>' +
        (extra ? '<div class="ssec">' + t('اللعب') + '</div>' + extra : '') +
        (opts.onControlsScheme ? '<div class="srow"><b>' + t('طريقة التحكم') + '</b><span class="seg">' +
          '<button data-ctl="gestures" class="' + (opts.controlsScheme() === 'gestures' ? 'on' : '') + '">' + t('إيماءات (إيد واحدة)') + '</button>' +
          '<button data-ctl="buttons" class="' + (opts.controlsScheme() === 'buttons' ? 'on' : '') + '">' + t('أزرار') + '</button>' +
          '</span></div>' : '') +
        '<button class="sbtn" data-act="about">' + t('عن اللعبة') + '</button>' +
        '<button class="sbtn" data-act="main">' + t('ابدأ من جديد') + '</button>';
    } else if (name === 'settings') {
      body.innerHTML = '<div class="stitle">' + t('الإعدادات') + '</div>' +
        volRow('master', t('الصوت العام')) + volRow('engine', t('الموتور')) + volRow('radio', t('الراديو')) +
        '<div class="srow"><b>' + t('الجودة') + '</b><span class="seg">' +
        (opts.qualities || []).map((q) => '<button data-q="' + q.k + '" class="' + (q.k === opts.quality() ? 'on' : '') + '">' + t(q.label) + '</button>').join('') +
        '</span></div>' +
        '<div class="srow"><b>' + t('الوقت') + '</b><span class="seg">' +
        [['morning', 'صباح'], ['noon', 'ظهر'], ['sunset', 'عصر'], ['dusk', 'غروب'], ['night', 'ليل']].map(([k, l]) => '<button data-t="' + k + '" class="' + (k === opts.time() ? 'on' : '') + '">' + t(l) + '</button>').join('') +
        '</span></div>' +
        '<div class="srow"><b>' + t('اللغة') + '</b><span class="seg">' +
        '<button data-lang="ar" class="' + (getLang() === 'ar' ? 'on' : '') + '">' + t('عربي') + '</button>' +
        '<button data-lang="en" class="' + (getLang() === 'en' ? 'on' : '') + '">English</button>' +
        '</span></div>' +
        '<div class="srow"><b>' + t('الحفظ') + '</b><span class="seg"><button data-act="export">' + t('تصدير') + '</button><button data-act="import">' + t('استيراد') + '</button><button data-act="clear" class="danger">' + (getLang() === 'en' ? 'Erase' : 'مسح') + '</button></span></div>' +
        '<button class="sbtn" data-act="back">' + t('رجوع') + '</button>';
    } else if (name === 'controls') {
      // الشيت طويل: المحتوى بيسكرول جوه .sscroll وزرار الرجوع ثابت تحت بره منطقة السكرول
      const rows = keyHelp().map((r) => '<div class="srow"><b>' + r.ar + '</b><span class="kbd">' + r.keys + '</span></div>').join('');
      body.innerHTML = '<div class="sscroll">' +
        '<div class="stitle">' + t('التحكم') + '</div>' +
        rows +
        '<div class="ssec">' + t('على الموبايل') + '</div>' +
        '<div class="srow"><b>' + t('بنزين') + '</b><span>' + t('زرار ▲ تحت، أو اسحب على الشاشة (الوضع الافتراضي) — وفيه «غاز ثابت» بيسيب العربية ماشية لوحدها لحد ما تفرمل') + '</span></div>' +
        '<div class="srow"><b>' + t('توجيه') + '</b><span>' + t('اسحب يمين/شمال على الشاشة، أو أزرار ◀ ▶ تحت') + '</span></div>' +
        '<div class="srow"><b>' + t('فرامل') + '</b><span>' + t('زرار ▼ تحت، أو اسحب لتحت') + '</span></div>' +
        '<div class="srow"><b>' + t('فرامل يد') + '</b><span>' + t('زرار «فرامل يد»، أو خبطة سريعة لتحت بالسحب') + '</span></div>' +
        '<div class="srow"><b>' + t('كلاكس / خريطة') + '</b><span>' + t('أزرار تحت') + '</span></div>' +
        '<div class="srow"><b>' + t('سهم الهدف') + '</b><span>' + t('على يمين الشاشة بيلف مع العربية') + '</span></div>' +
        '</div>' +
        '<div class="sfoot"><button class="sbtn" data-act="back">' + t('رجوع') + '</button></div>';
      body.classList.add('sfoot');
    } else if (name === 'about') {
      body.innerHTML = '<div class="stitle">' + t('تاكسي القاهرة 4.0') + '</div>' +
        '<div class="srow"><b>' + t('المحرك') + '</b><span>Babylon.js + Rapier</span></div>' +
        '<div class="srow"><b>' + t('النسخة') + '</b><span>' + (opts.build ? opts.build() : '') + '</span></div>' +
        '<div class="srow"><b>' + t('الدمج') + '</b><span>' + t('أنظمة 3.1.0 على محرك 4.0') + '</span></div>' +
        '<div class="srow"><b>' + t('الصور والأصوات') + '</b><span>' + t('الأصوات مولّدة داخليًا · الموديلات والتكسشرات من مصادر مفتوحة (CC0) — التفاصيل في ملف التراخيص') + '</span></div>' +
        '<div class="srow"><b>' + t('خريطة البيئة') + '</b><span>' + t('مكوّنات البيئة من Babylon.js — رخصة CC BY 4.0') + '</span></div>' +
        /* b1049 (الإدارة/المراجعة القانونية): سطر إخلاء مسؤولية واحد — الأسماء الحقيقية
           هتتغير قبل النشر على المنصات، والسطر ده بيغطى الشكل لحد ساعتها. */
        '<div class="srow"><b>' + t('العربيات') + '</b><span>' + t('كل العربيات في اللعبة خيالية.') + '</span></div>' +
        '<div class="srow"><b>ODbL</b><span>' + t('بيانات الخريطة © مساهمو OpenStreetMap، متاحة تحت رخصة Open Database License (ODbL). https://www.openstreetmap.org/copyright') + '</span></div>' +
        '<button class="sbtn" data-act="back">' + t('رجوع') + '</button>';
    }
    // أي شاشة بتتبني بعد startI18n لازم تترجم هنا — الشاشات دي مبنية بالكود
    translateTree(body, true);
    if (box) box.hidden = false;
    open = name;
    if (opts.onPauseChange) opts.onPauseChange(true);
  }

  function close() { if (box) box.hidden = true; open = null; parent = null; if (opts.onPauseChange) opts.onPauseChange(false); }
  // رجوع خطوة واحدة جوّه الشاشات (إعدادات → وقفة) — زرار رجوع المتصفح بيستخدمها
  function back() { if (parent) { render(parent); return true; } return false; }

  // Esc: لو فيه شاشة جوّه شاشة نرجع، لو مفتوح نقفل، لو مفيش حاجة نفتح الوقفة.
  // ولو فيه حاجة تانية مفتوحة (جراج/تحديات/كارت نتيجة) منعملش حاجة عشان منركبش شاشة فوقها
  function esc() {
    if (!open && opts.isBlocked && opts.isBlocked()) return false;
    if (open) {
      // Esc = إغلاق كامل لأي شاشة (الإعدادات/التحكم/عن اللعبة كانت بترجع للوقفة وتفضل مفتوحة).
      // الرجوع خطوة واحدة بيفضل شغل زرار «رجوع» اللي جوه الشاشة.
      close();
      return true;
    }
    render('pause');
    return true;
  }

  if (box) {
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) { if (e.target === box) close(); return; }
      const act = b.dataset.act;
      if (b.dataset.lang) { setLang(b.dataset.lang); if (opts.onLangChange) { try { opts.onLangChange(); } catch (e) {} } render('settings', parent); return; }
      if (b.dataset.q) { opts.onQuality(b.dataset.q); render('settings', parent); return; }
      if (b.dataset.t) { opts.onTime(b.dataset.t); render('settings', parent); return; }
      if (act === 'resume') { close(); return; }
      if (act === 'back') { if (parent) render(parent); else close(); return; }
      if (act === 'rescue') { if (opts.onRescue) opts.onRescue(); close(); return; }
      if (act === 'settings') { render('settings', open); return; }
      if (act === 'controls') { render('controls', open); return; }
      if (act === 'about') { render('about', open); return; }
      // زراير اللعب: نقفل الوقفة الأول (الشاشة z-index أعلى من الجراج والتحديات)
      if (act === 'garage') { close(); if (opts.onGarage) opts.onGarage(); return; }
      if (act === 'chals') { close(); if (opts.onChallenges) opts.onChallenges(); return; }
      if (act === 'trials') { close(); if (opts.onTrials) opts.onTrials(); return; }
      if (act === 'cancelChallenge') { opts.onCancelChallenge?.(); close(); return; }
      if (act === 'race') { close(); if (opts.onRace) opts.onRace(); return; }
      if (act === 'story') { close(); if (opts.onStory) opts.onStory(); return; }
      const ctlBtn = e.target.closest ? e.target.closest('[data-ctl]') : null;
      if (ctlBtn && opts.onControlsScheme) { opts.onControlsScheme(ctlBtn.dataset.ctl); render('pause'); return; }
      if (act === 'mute') { if (opts.onMute) opts.onMute(); render('pause'); return; }
      if (act === 'radio') { if (opts.onRadio) opts.onRadio(); render('pause'); return; }
      if (act === 'station') { if (opts.onStation) opts.onStation(); render('pause'); return; }
      if (act === 'export') { exportSave(); return; }
      /* b363: مسح الحفظ — ضغطتين في ٤ ثواني. الضغطة الأولى بتسلّح الزرار، والتانية بتمسح.
         مفيش confirm() لأن المتصفحات بتحجبه في بعض السياقات. */
      if (act === 'clear') {
        const btn = e.target && e.target.closest ? e.target.closest('[data-act="clear"]') : null;
        const now = Date.now();
        if (!clearArmed || now - clearArmed > 4000) {
          clearArmed = now;
          if (btn) { btn.textContent = getLang() === 'en' ? 'Sure? tap again' : 'متأكد؟ اضغط تاني'; btn.classList.add('armed'); }
          return;
        }
        clearArmed = 0;
        try { for (const k of Object.keys(localStorage)) if (isSaveKey(k)) localStorage.removeItem(k); } catch (err) {}
        location.reload();
        return;
      }
      if (act === 'import') {
        const inp = document.createElement('input');
        inp.type = 'file'; inp.accept = '.json,application/json';
        inp.onchange = () => { if (inp.files && inp.files[0]) importSave(inp.files[0]); };
        inp.click(); return;
      }
      if (act === 'main') { close(); if (opts.onReset) opts.onReset(); return; }
      if (act === 'lobby') { close(); if (opts.onLobby) opts.onLobby(); return; }
    });
    box.addEventListener('input', (e) => {
      const r = e.target.closest('input[type=range]');
      if (r && r.dataset.vol && opts.audio) opts.audio.setVolume(r.dataset.vol, parseFloat(r.value));
    });
  }

  return { open: render, close, esc, back, isOpen: () => !!open, name: () => open };
}
