/* الواجهة: القوائم (رئيسية، أوضاع، إعدادات، صوت، تحكم، جراج، إيقاف مؤقت) + شاشة اللعب (HUD) + الخريطة الصغيرة
   Menus, settings, HUD and radar minimap. */
(function (CT) {
  'use strict';
  const SV = CT.save, G = CT.game, D = CT.DATA, A = CT.audio, W = CT.world, M = CT.map, U = CT.U;
  const $ = id => document.getElementById(id);
  const UI = CT.ui = { stack: [], cur: null, cache: {} };
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);


  // ---------- أيقونات SVG (بدل الإيموجي، عشان تبان على كل متصفح) ----------
  const IC = {
    taxi: '<path d="M4 13.5l1.8-4.2A2 2 0 017.6 8h8.8a2 2 0 011.8 1.3l1.8 4.2v4.3a1 1 0 01-1 1H5a1 1 0 01-1-1z"/><path d="M9.5 8V6.2h5V8"/><path d="M10.5 4.6h3"/><path d="M7.2 13.5h9.6"/><circle cx="8" cy="18.8" r="1.5"/><circle cx="16" cy="18.8" r="1.5"/>',
    bolt: '<path d="M13 2.5L5 14h6l-1 7.5L19 10h-6z"/>',
    play: '<path d="M8 5l11 7-11 7z" fill="currentColor" stroke="none"/>',
    wrench: '<path d="M14.5 7.5a4 4 0 105.7 5.7l1.3-1.3-2-2 1.4-1.4a4 4 0 00-5.7-5.7l-1.4 1.4 2 2z"/><path d="M11.5 10.5L3 19v2h2l8.5-8.5"/>',
    gear: '<circle cx="12" cy="12" r="3.1"/><path d="M12 2.6l1.4 2.1 2.5-.6.6 2.5 2.5.6-.6 2.5 2.1 1.4-2.1 1.4.6 2.5-2.5.6-.6 2.5-2.5-.6L12 21.4l-1.4-2.1-2.5.6-.6-2.5-2.5-.6.6-2.5L3.5 12.9l2.1-1.4-.6-2.5 2.5-.6.6-2.5 2.5.6z"/>',
    pad: '<rect x="2" y="7" width="20" height="10" rx="4.5"/><path d="M7 12h3M8.5 10.5v3"/><circle cx="16" cy="11" r="1"/><circle cx="18.2" cy="13.2" r="1"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6h.01"/>',
    speaker: '<path d="M4 10v4h3l4.5 3.5v-15L7 10H4z"/><path d="M15 9.2a4 4 0 010 5.6M17.8 6.4a8 8 0 010 11.2"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="9.5" r="1.6"/><path d="M4 18l5-5 4 4 3-3 4 4"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    db: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>',
    home: '<path d="M4 11l8-7 8 7"/><path d="M6.5 10v10h11V10"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
    flag: '<path d="M5 3v18"/><path d="M5 4.5h13l-2.2 4 2.2 4H5"/>',
    medal: '<circle cx="12" cy="15" r="5"/><path d="M8 3l3 6M16 3l-3 6"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" fill="currentColor" stroke="none"/>',
    coin: '<rect x="2" y="6" width="20" height="12" rx="2.5"/><circle cx="12" cy="12" r="3"/><path d="M6 12h.01M18 12h.01"/>',
    fuel: '<path d="M4 21V5.5A2.5 2.5 0 016.5 3h3A2.5 2.5 0 0112 5.5V21"/><path d="M2.5 21h11"/><path d="M6.5 8h3"/><path d="M12 10h3l3 3v5.5a2 2 0 11-4 0V15h-2"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
    kb: '<rect x="2" y="6" width="20" height="12" rx="2.5"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8"/>',
    phone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10.5 18.5h3"/>',
    flame: '<path d="M12 3c4 5 6 7 6 10.5a6 6 0 11-12 0c0-2 1-3.2 2.2-4.2.1 2 1 3.2 2 3.2.2-3.4 1.1-6.5 1.8-9.5z"/>',
    siren: '<path d="M6 18v-3.5a6 6 0 0112 0V18z"/><path d="M4 18h16v3H4z"/><path d="M12 2.5v2M3.5 7l1.6 1.6M20.5 7l-1.6 1.6"/>',
    warn: '<path d="M12 3.2l9 16.3H3z"/><path d="M12 9.5v5M12 17.4h.01"/>',
    check: '<path d="M4.5 12.5l5 5L20 6.5"/>',
    box: '<rect x="4" y="4" width="16" height="16" rx="3"/>',
    radio: '<rect x="3" y="8" width="18" height="12" rx="2.5"/><path d="M7 8l12-4"/><circle cx="8" cy="14" r="2"/><path d="M14 12.5h4M14 16h4"/>',
    horn: '<path d="M4 10v4h3l6 4V6L7 10H4z"/><path d="M16.5 9a4.5 4.5 0 010 6"/>',
    back: '<path d="M9 5l7 7-7 7"/>',
    pause: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    nav: '<path d="M12 20V4"/><path d="M6 10l6-6 6 6"/>'
  };
  const I = (n, sz, cls) => '<svg class="i ' + (cls || '') + '" viewBox="0 0 24 24" width="' + (sz || 18) + '" height="' + (sz || 18) +
    '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[n] || '') + '</svg>';

  // ---------- أدوات العرض ----------
  const panel = (title, body, o) => {
    o = o || {};
    return '<div class="screen' + (o.dim ? ' dim' : '') + '"><div class="panel ' + (o.cls || '') + '"><header>' +
      (o.back === false ? '' : '<button class="icon" data-act="back" aria-label="رجوع">›</button>') +
      '<h2>' + title + '</h2></header><main>' + body + '</main>' + (o.footer ? '<footer>' + o.footer + '</footer>' : '') + '</div></div>';
  };
  const plain = t => esc(String(t).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
  const sndStat = () => { const a = CT.audio; const st = a && a.ctx ? a.ctx.state : 'none'; return st + (SV.settings.mute ? ' · مكتوم' : ''); };
  const btn = (act, label, cls, arg) => '<button class="btn ' + (cls || '') + '" data-act="' + act + '" aria-label="' + plain(label) + '"' + (arg !== undefined ? ' data-arg="' + arg + '"' : '') + '>' + label + '</button>';
  const slider = (key, label, icon) => '<label class="row"><span>' + icon + ' ' + label + '</span><input type="range" min="0" max="100" value="' + Math.round(SV.settings[key] * 100) + '" data-set="' + key + '"><b id="sv_' + key + '">' + Math.round(SV.settings[key] * 100) + '%</b></label>';
  const seg = (key, opts, cur) => '<div class="seg" role="group" aria-label="' + esc(key) + '">' + opts.map((o, i) => '<button class="' + (i === cur ? 'on' : '') + '" data-seg="' + key + '" data-arg="' + i + '" aria-label="' + esc(o) + '" aria-pressed="' + (i === cur) + '">' + o + '</button>').join('') + '</div>';
  const kbd = k => '<kbd>' + k + '</kbd>';
  const prof = () => { const p = SV.profile; return '<div class="profile"><span>' + I('user') + ' ' + esc(SV.settings.name || 'سواق') + '</span><span>' + I('star') + ' مستوى ' + p.lvl + '</span><span>' + I('coin') + ' ' + U.fmtMoney(p.money) + ' ج.م</span></div>'; };

  // ---------- الشاشات ----------
  const SCREENS = {
    /* شاشة أول مرة: بتظهر مرة واحدة بس */
    welcome() {
      return panel('', '<div class="hero"><div class="logo">' + I('taxi',72) + '</div><h1>أهلاً يا كابتن</h1>' +
        '<p class="sub">هتوصل الركاب وتاخد أجرة. كل ما تسوق أنضف، البقشيش يكبر.</p></div>' +
        '<div class="krow"><span>' + kbd('W') + ' بنزين</span><b>' + kbd('A') + ' / ' + kbd('D') + ' توجيه</b></div>' +
        '<div class="krow"><span>' + kbd('Space') + ' دريفت</span><b>' + kbd('Esc') + ' إيقاف</b></div>' +
        '<div class="krow"><span>على الموبايل: أزرار على الشاشة</span><b>لمسة واحدة</b></div>',
        { back: false, cls: 'center', footer: btn('startNow', 'يلا بينا', 'primary big') + btn('welcomeControls', 'اقرا التحكم كله') });
    },
    /* الشاشة الرئيسية */
    main() {
      const p = SV.profile;
      return panel('', '<div class="hero"><div class="logo">' + I('taxi',72) + '</div><h1>تاكسي القاهرة</h1>' +
        '<p class="sub">لعبة سواقة على كورنيش النيل</p></div>' + prof() +
        '<div class="stack">' + btn('modes', I('play') + ' ابدأ اللعب', 'primary big') +
        btn('shift', I('taxi') + ' الوردية اليومية <small>5 ركاب · 8 دقايق</small>') +
        btn('garage', I('wrench') + ' الجراج والتعديلات') +
        btn('settings', I('gear') + ' الإعدادات') +
        btn('controls', I('pad') + ' طريقة اللعب') +
        btn('about', I('info') + ' عن اللعبة') + '</div>' +
        '<div class="meta">النسخة ' + CT.CFG.version + ' · <button data-act="cont">استمرار آخر حفظ</button></div>',
        { back: false, cls: 'center' });
    },
    modes() {
      const card = (mode, ico, t, d, tag) => '<div class="card"><div class="ico">' + ico + '</div><h3>' + t + '</h3><p>' + d + '</p>' + (tag ? '<span class="tag">' + tag + '</span>' : '') + btn('play', 'العب', 'primary', mode) + '</div>';
      return panel('اختار وضع اللعب', '<div class="cards">' +
        card('free', I('home',26), 'لعب حر', 'اتجول، وصّل ركاب، واكسب. من غير ضغط.') +
        card('shift', I('taxi',26), 'وردية', '5 ركاب ورا بعض في 8 دقايق. كل مشوار بيزود الفلوس والسمعة.', '5 ركاب · 8 دقايق') +
        card('missions', I('list',26), 'مهمات', 'قصة في 3 فصول + أرشيف المهمات القديمة.', (CT.SYS && CT.SYS.story) ? ('الفصل ' + CT.SYS.story.current().chapter.no + ' · ' + CT.SYS.story.current().mission.title) : '') +
        card('race', I('flag',26), 'سباق', 'لفّات في شوارع القاهرة ضد 3 منافسين.') + '</div>', { cls: 'wide' });
    },
    raceLobby() {
      const b = SV.profile.best.race;
      return panel('تجهيز السباق', '<div class="lobby"><p>6 بوابات في شوارع القاهرة، 3 منافسين. عدّي كل البوابات بالترتيب وخلّص اللفّات.</p>' +
        '<div class="row"><span>' + I('flag') + ' عدد اللفّات</span>' + seg('laps', ['1', '2', '3'], (G.laps || 2) - 1) + '</div>' +
        '<div class="row"><span>' + I('star') + ' أحسن وقت ليك</span><b>' + (b ? Math.floor(b / 60) + ':' + String(Math.floor(b % 60)).padStart(2, '0') : '—') + '</b></div>' +
        '<p class="hint">البوابات 6 · اضغط على كل بوابة بالترتيب</p></div>',
        { footer: btn('startRace', I('flag') + ' ابدأ السباق', 'primary big') });
    },
    /* تجهيز المهمة */
    missionPrep() {
      const st = CT.SYS && CT.SYS.story;
      if (!st) return panel('تجهيز المهمة', '<section><p>المهمات مش جاهزة.</p></section>', { footer: btn('startMission', 'ابدأ', 'primary big') });
      const cur = st.current(), m = cur.mission, ch = cur.chapter, pay = m.payout || {};
      const total = st.chapters.reduce((a, c) => a + c.missions.length, 0);
      return panel('تجهيز المهمة', '<section><h3>' + esc(m.title) + '</h3>' +
        '<p class="hint">الفصل ' + ch.no + ' من ' + st.chapters.length + ' · ' + esc(ch.title) + '</p>' +
        '<p>' + esc(m.brief || '') + '</p>' +
        '<div class="krow"><span>العميل</span><b>' + esc(m.client || '—') + '</b></div>' +
        (m.destination ? '<div class="krow"><span>المشوار</span><b>' + esc(m.destination) + '</b></div>' : '') +
        (m.timeLimit ? '<div class="krow"><span>الوقت</span><b>' + Math.round(m.timeLimit) + ' ثانية</b></div>' : '') +
        '<div class="krow"><span>المكافأة</span><b>+' + (pay.cash || 0) + ' ج.م' + (pay.parts ? ' · ' + pay.parts + ' قطعة' : '') + '</b></div>' +
        '<p class="hint">' + Object.keys(st.progress.done).length + ' / ' + total + ' مهمة خلصت</p></section>',
        { footer: btn('startMission', 'ابدأ', 'primary big') });
    },
    settings() {
      const s = SV.settings;
      return panel('الإعدادات', '<section><h3>' + I('speaker') + ' الصوت</h3>' + slider('master', 'الصوت العام', I('speaker')) + slider('engine', 'المحرك', I('taxi')) + slider('sfx', 'المؤثرات', I('speaker')) + slider('radio', 'الراديو', I('radio')) +
        '<div class="row"><span>' + I('radio') + ' المحطة</span>' + seg('station', ['مقفول'].concat(A.stations.map(x => x.n.split('·')[0].trim())), s.station) + '</div>' +
        '<div class="row"><span>' + I('speaker') + ' كتم الكل</span>' + seg('mute', ['شغّال', 'مكتوم'], s.mute ? 1 : 0) + '</div>' +
        '<div class="row"><span>' + I('speaker') + ' اختبار الصوت</span>' + btn('sndTest', 'جرّب', 'sm') + '<b>' + sndStat() + '</b></div></section>' +
        '<section><h3>' + I('image') + ' الرسومات</h3><div class="row"><span>الجودة</span>' + seg('quality', CT.CFG.quality.map(q => q[0].split('/')[0].trim()), s.quality) + '</div>' +
        '<div class="row"><span>الوقت</span>' + seg('tod', W.TOD.map(t => t.n.split('/')[0].trim()), s.tod) + '</div>' +
        '<div class="row"><span>مؤثرات إضافية (دخان وشرر)</span>' + seg('fx', ['مقفولة', 'شغالة'], s.fx === false ? 0 : 1) + '</div></section>' +
        '<section><h3>' + I('pad') + ' اللعب</h3><label class="row"><span>' + I('user') + ' اسم السواق</span><input type="text" id="setName" maxlength="14" value="' + esc(s.name) + '" placeholder="سواق"></label>' +
        '<div class="row"><span>أزرار اللمس</span>' + seg('touch', ['تلقائي', 'ظاهرة', 'مخفية'], ['auto', 'on', 'off'].indexOf(s.touch)) + '</div>' +
        '<div class="row"><span>السرعة</span><b>كم/س</b></div>' +
        '<div class="row"><span>حساسية الدركسيون</span>' + seg('steer', ['هادية', 'عادية', 'سريعة'], (s.steer || 1)) + '</div></section>' +
        '<section><h3>' + I('sliders') + ' الإتاحة</h3>' +
        '<div class="row"><span>' + I('gear') + ' تقليل الحركة</span>' + seg('reduceMotion', ['مقفول', 'شغال'], s.reduceMotion ? 1 : 0) + '</div>' +
        '<div class="row"><span>' + I('warn') + ' تقليل الوميض</span>' + seg('reduceFlash', ['مقفول', 'شغال'], s.reduceFlash ? 1 : 0) + '</div>' +
        '<p class="hint">الإعدادين دول شغالين جوه اللعبة حتى لو الجهاز مش مفعّل فيهم نفس الحاجة.</p></section>' +
        '<section><h3>' + I('db') + ' البيانات</h3>' +
        '<div class="row"><span>ملف الحفظ</span>' + btn('saveExport', 'تنزيل ملف الحفظ') + btn('saveImport', UI.armImport ? 'تأكيد الاستبدال؟' : 'تحميل ملف حفظ') + '</div>' +
        '<p class="hint">ملف JSON فيه تقدمك كله. التحميل بيستبدل الحفظ الحالي بعد تأكيد، ومحتاج موافقتك قبل ما يكتب.</p>' +
        '<div class="row"><span>مسح التقدم</span>' + btn('reset', UI.armReset ? 'اضغط تاني للتأكيد' : 'مسح', 'danger') + '</div>' +
        '<div class="row"><span>استعادة الإعدادات الافتراضية</span>' + btn('restore', 'استعادة') + '</div>' +
        '<div class="row"><span>الحقوق والتراخيص</span>' + btn('credits', 'اعرض') + '</div></section>');
    },
    controls() {
      const r = (k, t) => '<div class="krow"><span>' + k + '</span><b>' + t + '</b></div>';
      return panel('طريقة اللعب', '<section><h3>' + I('kb') + ' الكيبورد</h3>' +
        r(kbd('W') + ' / ' + kbd('↑'), 'بنزين') + r(kbd('S') + ' / ' + kbd('↓'), 'فرامل ورجوع') + r(kbd('A') + ' / ' + kbd('←'), 'يسار') + r(kbd('D') + ' / ' + kbd('→'), 'يمين') +
        r(kbd('Space'), 'فرملة يد · دريفت (Handbrake)') + r(kbd('Shift'), 'توربو (Turbo)') +
        r(kbd('C'), 'زاوية الكاميرا (Camera angle)') + r(kbd('Q') + ' / ' + kbd('E'), 'لف الكاميرا (Rotate camera)') +
        r(kbd('[') + ' / ' + kbd(']'), 'حجم الخريطة (Map size)') + r(kbd('Z') + ' / ' + kbd('X'), 'حجم الخريطة (Map size)') +
        r(kbd('R'), 'تغيير الراديو (Radio)') + r(kbd('H'), 'كلاكس (Horn)') + r(kbd('M'), 'كتم الصوت (Mute)') + r(kbd('Esc') + ' / ' + kbd('P'), 'إيقاف مؤقت (Pause)') + '</section>' +
        '<section><h3>' + I('phone') + ' الموبايل</h3><p>أزرار على الشاشة: سهم يمين وسهم شمال للتوجيه، سهم فوق بنزين، المربع فرامل، الموجة دريفت، البرق توربو، السماعة كلاكس، الراديو محطة.</p></section>' +
        '<section><h3>' + I('taxi') + ' إزاي تلعب</h3><p>روح للعمود الأصفر وخد الراكب، وصّله للعمود الأخضر. خد بالك من المشاة والبوليس عشان تقدير الراكب (A–F) والبقشيش. الدريفت والطيران والتوربو بيدّوا كومبو وفلوس.</p></section>');
    },
    about() {
      return panel('عن اللعبة', '<p>تاكسي القاهرة: لعبة سواقة ثلاثية الأبعاد في المتصفح بتشتغل على الكمبيوتر والموبايل. القاهرة على ضفتي النيل بشوارع وإشارات ومشاة.</p>' +
        '<p class="hint">مبنية بـ Three.js. الأصوات مولَّدة بالكود. النسخة ' + CT.CFG.version + '</p>' +
        '<div class="stack">' + btn('credits', I('info') + ' الحقوق والتراخيص') + '</div>');
    },
    credits() {
      return panel('الحقوق والتراخيص',
        '<section><h3>بيانات الخريطة</h3>' +
        '<p>بيانات الخريطة © مساهمو OpenStreetMap، متاحة تحت رخصة Open Database License (ODbL).</p>' +
        '<div class="links">' +
        '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">openstreetmap.org/copyright</a>' +
        '<a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">opendatacommons.org/licenses/odbl/1-0</a></div>' +
        '<p class="hint">مفيش أي دعم أو تأييد من OpenStreetMap أو مساهميها للعبة دي.</p></section>' +
        '<section><h3>مكتبات</h3>' +
        '<div class="krow"><span>Three.js</span><b>MIT</b></div>' +
        '<div class="krow"><span>خطوط النظام (system-ui)</span><b>خطوط الجهاز</b></div></section>' +
        '<section><h3>الصوت والصور</h3>' +
        '<p class="hint">كل الأصوات مولَّدة بالكود (Web Audio)، وكل التكسشرات مرسومة بالكود على Canvas. مفيش ملفات صوت أو صور من طرف تالت.</p></section>' +
        '<p class="hint">النسخة 3.0 · أساس ' + CT.CFG.version + '</p>', { back: 'about' });
    },
    pause() {
      // زرار الانسحاب بيظهر بس لما تكون فيه مهمة مفتوحة فعلاً
      const MS = CT.SYS && CT.SYS.missions;
      const onMission = !!(MS && MS.mission);
      return panel('إيقاف مؤقت', '<div class="stack">' + btn('resume', I('play') + ' كمّل اللعب', 'primary big') + btn('settings', I('gear') + ' الإعدادات') + btn('controls', I('pad') + ' التحكم') + btn('tasks', I('list') + ' المهام') +
        (onMission ? btn('abandon', I('back') + ' انسحاب من المهمة', 'danger') : '') +
        btn('rescue', I('nav') + ' رجّعني للطريق') +
        (G.mode !== 'race' && G.mode !== 'free' ? btn('summary', I('flag') + ' إنهاء الوردية') : '') + btn('toMain', I('home') + ' القائمة الرئيسية', 'danger') + '</div>', { back: false, cls: 'center', dim: true });
    },
    tasks() {
      const st = CT.SYS && CT.SYS.story, chs = CT.SYS && CT.SYS.challenges;
      let ms = '<p class="hint">المهمات مش جاهزة.</p>', cl = '';
      if (st) {
        const done = st.progress.done || {};
        ms = st.chapters.map(ch => '<h4>الفصل ' + ch.no + ' · ' + esc(ch.title) + '</h4>' +
          ch.missions.map(m => '<div class="krow"><span>' + (done[m.id] ? I('check') : I('box')) + ' ' + esc(m.title) + '</span><b>' + (done[m.id] ? 'تمت' : '—') + '</b></div>').join('')).join('');
      }
      if (chs) {
        cl = chs.list().map(c => '<div class="krow"><span>' + I('star') + ' ' + esc(c.name) + '</span><b>' + (c.best ? (c.best.score || c.best.time || '—') : 'لسه') + '</b></div>').join('');
      }
      return panel('المهمات والتحديات', '<section><h3>' + I('list') + ' القصة</h3>' + ms + '</section>' + (cl ? '<section><h3>' + I('star') + ' التحديات</h3>' + cl + '</section>' : ''));
    },
    garage() {
      const p = SV.profile, up = ['محرك', 'ناقل حركة', 'كاوتش وفرامل'];
      const cars = D.cars.map((c, i) => '<div class="krow car"><span>' + c.n + ' / ' + c.e + '<small>' + c.d + ' · ' + Math.round(c.lim * 3.6) + ' كم/س · 0-100 في ' + (c.t100 || '—') + 'ث · قبضة ' + c.grip + '</small></span>' +
        '<button class="btn sm ' + (i === p.cur ? 'on' : '') + '" data-act="car" data-arg="' + i + '">' + (i === p.cur ? 'مستخدمة' : p.own[i] ? 'استخدم' : (p.money >= c.price ? 'اشتري ' + c.price + ' ج.م' : c.price + ' ج.م')) + '</button></div>').join('');
      const ups = up.map((n, u) => '<div class="krow"><span>' + I('wrench') + ' ' + n + ' ' + p.upg[u] + '/3</span><button class="btn sm" data-act="upg" data-arg="' + u + '">' + (p.upg[u] >= 3 ? 'MAX' : 'ترقية ' + 100 * (p.upg[u] + 1) * (u === 0 ? 2 : 1)) + '</button></div>').join('');
      return panel(I('wrench') + ' الجراج', prof() + '<section><h3>العربيات</h3>' + cars + '</section><section><h3>التعديلات</h3>' + ups + '</section>');
    },
    /* كارت نتيجة الرحلة */
    tripResult(r) {
      const praise = r.gr === 'A' ? 'عاش يا كابتن! ' + I('star') : r.gr === 'B' ? 'تمام، كمل كده' : r.gr === 'C' ? 'مقبول، خد بالك' : r.gr === 'D' ? 'الراكب مش مبسوط' : 'خسارة، حاول تاني';
      const row = (a, b) => '<div class="krow"><span>' + a + '</span><b>' + b + '</b></div>';
      return panel('', '<div class="result card-result"><div class="grade g' + r.gr + '">' + r.gr + '</div>' +
        '<div class="money">+' + U.fmtMoney(r.total) + ' ج.م</div><div class="praise">' + praise + '</div>' +
        row('الأجرة', U.fmtMoney(r.fare) + ' ج.م') + row('البقشيش', U.fmtMoney(r.tip) + ' ج.م') + row('المسافة', r.km + ' م') +
        row('الوقت', r.sec + ' ث') + row('المخالفات', r.viol) + '</div>',
        { back: false, cls: 'center', footer: btn('resume', 'مشوار تاني', 'primary big') + btn('share', 'شارك النتيجة') });
    },
    summary(sh) {
      const r = G.run, av = r.gN ? ['F', 'D', 'C', 'B', 'A'][Math.round(r.gSum / r.gN)] : '—';
      const row = (a, b) => '<div class="krow"><span>' + a + '</span><b>' + b + '</b></div>';
      return panel(I('flag') + ' ملخص الوردية', prof() + row('إجمالي الكسب', U.fmtMoney(r.earned) + ' ج.م') + row('رحلات', r.trips) + row('متوسط التقدير', av) + row('بقشيش', U.fmtMoney(r.tips) + ' ج.م') +
        row('أحسن كومبو', '×' + G.stats.combo) + row('أعلى سرعة', Math.round(r.top) + ' كم/س') + row('مخالفات', r.viols) + (sh && sh.bonus ? row('مكافأة الوردية', U.fmtMoney(sh.bonus) + ' ج.م') : '') + (sh ? row('رحلات ناجحة', sh.good + '/' + sh.n) : ''), { back: false, footer: btn('toMain', 'القائمة الرئيسية', 'primary') + btn('resume', 'كمّل لعب') });
    },
    raceResult(res) {
      const t = res.t, row = (a, b) => '<div class="krow"><span>' + a + '</span><b>' + b + '</b></div>';
      return panel(I('flag') + ' نتيجة السباق', '<div class="hero"><div class="logo">' + (res.pos <= 3 ? I('medal',48) : I('flag',48)) + '</div><h1>المركز ' + res.pos + ' من 4</h1></div>' +
        row('الوقت', Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')) + row('الجايزة', res.rw + ' ج.م'), { back: false, footer: btn('startRace', 'سباق تاني', 'primary') + btn('toMain', 'القائمة الرئيسية') });
    }
  };

  // ---------- التنقل بين الشاشات ----------
  UI.show = function (name, arg, noPush) {
    const root = $('screens');
    if (UI.cur && !noPush && UI.cur !== name) UI.stack.push(UI.cur);
    UI.cur = name;
    const draw = () => {
      root.innerHTML = SCREENS[name](arg); root.classList.remove('hidden'); document.body.classList.add('menu');
      const np = root.querySelector('.panel'); if (np) np.style.animation = '';   // امسح أي أنيميشن خروج عالق
      const inp = $('setName'); if (inp) inp.oninput = () => { SV.settings.name = inp.value.trim(); };
    };
    // خروج الشاشة القديمة في ١٥٠ مللي، وبعدها الجديدة بتدخل في ٢٢٠
    const old = root.querySelector('.panel');
    if (old && !root.classList.contains('hidden')) {
      const tk = UI._tk = (UI._tk || 0) + 1;
      old.style.animation = 'panelOut 150ms cubic-bezier(.4,0,1,1) both';
      setTimeout(() => { if (tk === UI._tk) draw(); }, 140);
    } else draw();
  };
  UI.hide = function () { UI.armReset = false; UI.cur = null; UI.stack = []; $('screens').classList.add('hidden'); $('screens').innerHTML = ''; document.body.classList.remove('menu'); };
  UI.back = function () { const p = UI.stack.pop(); if (p) UI.show(p, undefined, true); else if (G.running) UI.pause(false); else UI.show('main', undefined, true); };
  UI.pause = function (on) {
    // مفيش لعب شغال: طلب الإيقاف بيوديك للقائمة الرئيسية، ومش بيسيب شاشة الترحيب مفتوحة
    if (!G.running) {
      if (on === false) { UI.hide(); return; }
      if (UI.cur === 'welcome' || !UI.cur) { UI.stack = []; UI.cur = null; UI.show('main'); }
      return;
    }
    if (on === false || (on === undefined && G.paused)) { G.paused = false; UI.hide(); $('hud').classList.remove('hidden'); return; }
    G.paused = true; UI.stack = []; UI.cur = null; UI.show('pause');
  };
  UI.startGame = function (mode, opt) {
    CT.audio.init(); UI.hide(); SV.settings.name = SV.settings.name || ''; G.start(mode, opt);
    if (mode === 'shift' && G.startShift) G.startShift();
    G.intro = G.opt && G.opt.skipIntro ? 0 : 5; $('hud').classList.remove('hidden');
    $('skip').classList.toggle('hidden', !(G.intro > 0)); UI.resetHud(); CT.save.commit();
  };

  // ---------- ملف الحفظ: تنزيل وتحميل ----------
  UI.saveFile = function () {
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf('cairo-taxi') === 0) keys.push(k); }
      const payload = { app: 'Cairo Taxi', format: 1, createdAt: new Date().toISOString(), entries: keys.map(k => [k, localStorage.getItem(k)]) };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'cairo-taxi-save.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      UI.msg('اتنزّل ملف الحفظ', 2200);
    } catch (e) { UI.msg('تعذّر تنزيل الملف · التخزين مقفول في المتصفح', 3200); }
  };
  UI.loadSaveFile = function () {
    // تأكيد قبل الاستبدال: أول ضغطة بتسلّح، تاني ضغطة بتفتح اختيار الملف
    if (!UI.armImport) {
      UI.armImport = true; UI.show('settings', undefined, true);
      setTimeout(() => { if (UI.armImport) { UI.armImport = false; if (UI.cur === 'settings') UI.show('settings', undefined, true); } }, 6000);
      return;
    }
    UI.armImport = false;
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'application/json,.json';
    inp.onchange = () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        try {
          const p = JSON.parse(String(rd.result || '{}'));
          if (p.app !== 'Cairo Taxi' || !Array.isArray(p.entries)) throw new Error('bad');
          let n = 0;
          p.entries.forEach(([k, v]) => {
            if (typeof k === 'string' && k.indexOf('cairo-taxi') === 0 && (typeof v === 'string' || v === null)) {
              if (v === null) localStorage.removeItem(k); else { localStorage.setItem(k, v); n++; }
            }
          });
          UI.msg('اتحمّل الحفظ (' + n + ') · جاري إعادة التحميل', 2400);
          setTimeout(() => location.reload(), 900);
        } catch (e) { UI.msg('الملف مش ملف حفظ صالح', 3000); }
      };
      rd.readAsText(f);
    };
    inp.click();
  };

  // ---------- أوامر الأزرار ----------
  const ACT = {
    back: UI.back, modes: () => UI.show('modes'), garage: () => UI.show('garage'), settings: () => UI.show('settings'), controls: () => UI.show('controls'),
    about: () => UI.show('about'), credits: () => UI.show('credits'), tasks: () => UI.show('tasks'), summary: () => UI.show('summary'),
    saveExport: () => UI.saveFile(),
    saveImport: () => UI.loadSaveFile(),
    cont: () => UI.show('modes'),
    play: a => { if (a === 'race') UI.show('raceLobby'); else if (a === 'missions') UI.show('missionPrep'); else UI.startGame(a); },
    shift: () => UI.startGame('shift'),
    startNow: () => { SV.settings.seen = true; SV.commit(); UI.show('main'); },
    welcomeControls: () => { SV.settings.seen = true; SV.commit(); UI.show('controls'); },
    startMission: () => UI.startGame('missions'),
    startRace: () => UI.startGame('race', { laps: G.laps || 2 }),
    resume: () => UI.pause(false),
    // رجّعني للطريق: الواجهة بتطلب النقل بس؛ اللي بينفّذه المالك (CT.rescue / game.rescue / game.recover)
    rescue: () => { const ok = UI.rescue(); if (ok && G.paused) UI.pause(false); },
    // انسحاب من المهمة: بيقفل القائمة ويرجّع اللعب، وسيبة المهمة نفسها شغل missions.js
    abandon: () => {
      const MS = CT.SYS && CT.SYS.missions;
      if (!MS || !MS.mission || typeof MS.abandon !== 'function') { UI.msg('مفيش مهمة مفتوحة تنسحب منها', 2400); return; }
      UI.pause(false);                     // اقفل القائمة الأول، عشان أي شاشة بتفتحها missions.js متتقفلش
      let ok = false;
      try { ok = MS.abandon() !== false; } catch (e) { ok = false; }
      UI.notify(ok ? 'warn' : 'info', ok ? 'سيبت المهمة' : 'معرفناش نلغي المهمة', 2600);
    },
    share: () => UI.share(),
    sndTest: () => CT.sndTest(),
    restore: () => { SV.settings = SV.defaults(); SV.commit(); A.apply(); UI.applyTouch(); UI.applyA11y(); UI.show('settings', undefined, true); },
    toMain: () => { G.quit(); $('hud').classList.add('hidden'); UI.stack = []; UI.cur = null; UI.show('main'); },
    reset: () => { if (UI.armReset) SV.reset(); else { UI.armReset = true; UI.show('settings', undefined, true); } },
    car(i) { const p = SV.profile, c = D.cars[i]; if (!p.own[i]) { if (p.money < c.price) { UI.msg('معاكش فلوس كفاية لـ ' + c.n + ' · محتاج ' + U.fmtMoney(c.price) + ' ج.م ومعاك ' + U.fmtMoney(p.money), 2800); return; } p.money -= c.price; p.own[i] = 1; A.sfx('coin'); } p.cur = +i; G.applyCarLook(); SV.commit(); UI.show('garage', undefined, true); },
    upg(u) { const p = SV.profile, c = 100 * (p.upg[u] + 1) * (u == 0 ? 2 : 1); if (p.upg[u] >= 3) return; if (p.money < c) { UI.msg('معاكش فلوس كفاية للترقية · محتاج ' + U.fmtMoney(c) + ' ج.م', 2600); return; } p.money -= c; p.upg[u]++; A.sfx('coin'); SV.commit(); UI.show('garage', undefined, true); }
  };
  const SEG = {
    laps: i => { G.laps = i + 1; UI.show('raceLobby', undefined, true); },
    station: i => { A.setStation(+i); SV.commit(); UI.show('settings', undefined, true); },
    mute: i => { SV.settings.mute = i == 1; A.apply(); UI.show('settings', undefined, true); },
    quality: i => { SV.settings.quality = +i; CT.applyQuality(); SV.commit(); UI.show('settings', undefined, true); },
    tod: i => { SV.settings.tod = +i; W.setTod(+i); SV.commit(); UI.show('settings', undefined, true); },
    fx: i => { SV.settings.fx = i === 1; SV.commit(); UI.show('settings', undefined, true); },
    steer: i => { SV.settings.steer = +i; SV.commit(); UI.show('settings', undefined, true); },
    reduceMotion: i => { SV.settings.reduceMotion = +i === 1; UI.applyA11y(); SV.commit(); UI.show('settings', undefined, true); },
    reduceFlash: i => { SV.settings.reduceFlash = +i === 1; UI.applyA11y(); SV.commit(); UI.show('settings', undefined, true); },
    touch: i => { SV.settings.touch = ['auto', 'on', 'off'][i]; UI.applyTouch(); SV.commit(); UI.show('settings', undefined, true); }
  };

  /** مشاركة نتيجة المشوار كصورة */
  UI.share = function () {
    const r = UI.lastTrip; if (!r) return;
    const cv = document.createElement('canvas'); cv.width = 720; cv.height = 720;
    const g = cv.getContext('2d');
    g.fillStyle = '#06141A'; g.fillRect(0, 0, 720, 720);
    g.fillStyle = '#FFC800'; g.font = '700 34px system-ui,Tahoma'; g.textAlign = 'center'; g.fillText('تاكسي القاهرة', 360, 90);
    g.fillStyle = ({ A: '#FFD24A', B: '#C7D1D8', C: '#C98A4B', D: '#7A868C', F: '#E5484D' })[r.gr] || '#fff';
    g.font = '800 200px system-ui,Tahoma'; g.fillText(r.gr, 360, 330);
    g.fillStyle = '#2ECC71'; g.font = '800 56px system-ui,Tahoma'; g.fillText('+' + r.total + ' ج.م', 360, 430);
    g.fillStyle = '#9DB2BA'; g.font = '400 26px system-ui,Tahoma';
    g.fillText(r.km + ' متر · ' + r.sec + ' ثانية · ' + r.viol + ' مخالفة', 360, 500);
    g.fillStyle = '#5E6F77'; g.font = '400 22px system-ui,Tahoma'; g.fillText('Cairo Taxi', 360, 660);
    const done = blob => {
      if (!blob) return;
      const f = new File([blob], 'cairo-taxi.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: 'نتيجة المشوار' }).catch(() => {}); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'cairo-taxi.png'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    };
    if (cv.toBlob) cv.toBlob(done, 'image/png');
  };

  UI.init = function () {
    const root = $('screens');
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-act],[data-seg]'); if (!b) return;
      A.sfx('click');
      if (b.dataset.seg) { SEG[b.dataset.seg](b.dataset.arg); return; }
      const f = ACT[b.dataset.act]; if (f) f(b.dataset.arg);
    });
    root.addEventListener('input', e => {
      const k = e.target.dataset.set; if (!k) return; SV.settings[k] = e.target.value / 100; const l = $('sv_' + k); if (l) l.textContent = e.target.value + '%'; A.apply();
    });
    $('btnPause').onclick = () => UI.pause();
    const bf = $('btnFull'); if (bf) bf.onclick = () => UI.toggleFull();
    // لوحة دليل الأماكن: لمسة على الشريط بتفتحها وتقفلها، ولمسة على سطر زبون بتختاره
    const tk0 = $('hTask'); if (tk0) tk0.addEventListener('click', ev => {
      if (!tk0.classList.contains('pax')) return;
      A.sfx('click');
      const row = ev.target && ev.target.closest ? ev.target.closest('.paxrow') : null;
      if (row) { G.pickReq = true; UI.paxOpen = false; return; }
      UI.paxOpen = !UI.paxOpen;
    });
    const rb0 = $('btnRescue'); if (rb0) rb0.onclick = () => { A.sfx('click'); UI.rescue(); };
    const rg = $('rotGo');
    if (rg) rg.onclick = () => { SV.settings.orient = 'portrait'; $('rotate').classList.add('hidden'); clearTimeout(UI._rotT); SV.commit(); };
    addEventListener('resize', () => { UI.applyTouch(); if (innerHeight > innerWidth) UI.orient(); else $('rotate').classList.add('hidden'); });
    $('skip').onclick = () => { G.intro = 0; CT.cam.skip(); };
    UI.bindTouch();
    const bd0 = $('bd'); if (bd0) { bd0.addEventListener('pointerdown', ev => { ev.preventDefault(); A.sfx('click'); UI.msg('راديو: ' + A.next(), 2500); }); bd0.addEventListener('click', () => { if (!window.PointerEvent) { A.sfx('click'); UI.msg('راديو: ' + A.next(), 2500); } }); }
    G.hooks.msg = UI.msg; G.hooks.say = UI.say; G.hooks.dispute = UI.dispute; G.hooks.garage = () => { G.paused = true; UI.show('garage'); };
    G.hooks.raceDone = res => { G.paused = true; UI.show('raceResult', res); };
    G.hooks.tripDone = res => { UI.lastTrip = res; G.paused = true; UI.show('tripResult', res); };
    G.hooks.shiftDone = sh => { UI.show('summary', sh); };
    UI.applyTouch();
  };
  /** إعدادات الإتاحة: بتتحول لكلاس على html عشان الـCSS والكانفس يسمعوا */
  UI.applyA11y = function () {
    const r = document.documentElement;
    r.classList.toggle('rm', !!SV.settings.reduceMotion);
    r.classList.toggle('rf', !!SV.settings.reduceFlash);
    if (CT.fx && CT.fx.a11y) CT.fx.a11y();
  };
  UI.applyTouch = function () {
    const t = SV.settings.touch, coarse = window.matchMedia && matchMedia('(pointer:coarse)').matches;
    document.body.classList.toggle('touch', t === 'on' || (t === 'auto' && (coarse || Math.min(innerWidth, innerHeight) < 560)));
  };

  /** الوضع الطولي مدعوم بالكامل: مفيش شاشة «لفّ الموبايل» بتحجب اللعب ولا اللمس. */
  UI.orient = function () {
    const el = $('rotate');
    if (el) { clearTimeout(UI._rotT); el.classList.add('hidden'); }
    if (SV.settings.orient !== 'portrait') { SV.settings.orient = 'portrait'; try { SV.commit(); } catch (e) {} }
    return false;
  };

  /**
   * أزرار اللمس: pointer events مع setPointerCapture، وكل إصبع ليه حالته.
   * pointerleave مبيتفكّش الزرار (ده كان بيقطع الضغط على آيفون)، والرفع الحقيقي بس هو اللي بيفك.
   * وفي احتياطي touchstart/touchend للأجهزة اللي مش بتدعم Pointer Events.
   */
  UI.bindTouch = function () {
    if (UI._tbBound) return; UI._tbBound = true;
    const MAP = [['bl', 'l'], ['br', 'r'], ['bb', 'b'], ['bg', 'g'], ['bh', 'h'], ['bt', 't'], ['bk', 'hn']];
    const held = new Map();                     // pointerId → { key, el }
    const down = (el, key, id) => {
      if (id == null) return;
      if (held.has(id)) return;
      held.set(id, { key: key, el: el });
      G.keys[key] = 1; el.classList.add('on');
    };
    const up = id => {
      if (id == null) return;
      const h = held.get(id); if (!h) return;
      held.delete(id);
      let still = false; held.forEach(v => { if (v.key === h.key) still = true; });   // إصبع تاني ماسك نفس الزرار
      if (!still) G.keys[h.key] = 0;
      h.el.classList.remove('on');
    };
    const clearAll = () => { held.forEach(h => { G.keys[h.key] = 0; h.el.classList.remove('on'); }); held.clear(); };
    MAP.forEach(pair => {
      const el = $(pair[0]); if (!el) return;
      const key = pair[1];
      el.addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); try { el.setPointerCapture(ev.pointerId); } catch (e) {} down(el, key, ev.pointerId); });
      el.addEventListener('pointerup', ev => { ev.preventDefault(); up(ev.pointerId); });
      el.addEventListener('pointercancel', ev => up(ev.pointerId));
      el.addEventListener('lostpointercapture', ev => up(ev.pointerId));
      el.addEventListener('contextmenu', ev => ev.preventDefault());
      el.addEventListener('touchstart', ev => { if (window.PointerEvent) return; ev.preventDefault(); const t = ev.changedTouches && ev.changedTouches[0]; down(el, key, t ? 't' + t.identifier : 't0'); }, { passive: false });
      el.addEventListener('touchend', ev => { if (window.PointerEvent) return; ev.preventDefault(); const t = ev.changedTouches && ev.changedTouches[0]; up(t ? 't' + t.identifier : 't0'); }, { passive: false });
      el.addEventListener('touchcancel', ev => { if (window.PointerEvent) return; const t = ev.changedTouches && ev.changedTouches[0]; up(t ? 't' + t.identifier : 't0'); });
    });
    // إصبع اترفع برّه الزرار: بنفكّه هو بس، مش كل الأصابع
    addEventListener('pointerup', ev => up(ev.pointerId), true);
    addEventListener('pointercancel', ev => up(ev.pointerId), true);
    addEventListener('blur', clearAll);
    document.addEventListener('visibilitychange', () => { if (document.hidden) clearAll(); });
    UI.clearTouch = clearAll;
  };

  // ---------- رسائل وحوارات ----------
  let bubT = 0;
  // ---------- رسائل بأولويات: خطر > تحذير > نجاح > معلومة، اتنين على الشاشة وطابور ٣ ----------
  const DUR = { info: 1800, success: 2400, warn: 2800, danger: 3200, combo: 2200 };
  const PRI = { info: 0, success: 1, warn: 2, danger: 3, combo: 2 };
  const NQ = [];                      // طابور الرسائل (٣ بالكتير)
  const slots = [{ el: null, t: 0, pri: -1, txt: '', type: 'info' }, { el: null, t: 0, pri: -1, txt: '', type: 'info' }];
  function paint(i, type, txt) {
    const sl = slots[i]; if (!sl.el) sl.el = $(i ? 'msg2' : 'msg');
    sl.el.className = 'toast on ' + type; sl.pri = PRI[type] || 0; sl.txt = txt; sl.type = type;
    const ico = type === 'danger' ? 'warn' : type === 'warn' ? 'warn' : type === 'success' ? 'check' : type === 'combo' ? 'flame' : '';
    sl.el.textContent = '';
    if (ico) { const w = document.createElement('span'); w.className = 'tico'; w.innerHTML = I(ico, 16); sl.el.appendChild(w); }
    sl.el.appendChild(document.createTextNode(txt));
  }
  function clearSlot(i) { const sl = slots[i]; if (sl.el) sl.el.className = 'toast ' + sl.type; sl.t = 0; sl.pri = -1; sl.txt = ''; }
  function pump() {
    while (NQ.length) {
      const free = slots.findIndex(s => s.t <= 0);
      if (free < 0) return;
      const m = NQ.shift(); paint(free, m.type, m.txt); slots[free].t = (m.ms || DUR[m.type] || 2000) / 1000;
    }
  }
  UI.notify = function (type, txt, ms) {
    if (!txt) return;
    if (!DUR[type]) type = 'info';
    const dup = slots.some(s => s.t > 0 && s.txt === txt);
    if (dup) return;                                  // مفيش تكرار لنفس الرسالة
    const free = slots.findIndex(s => s.t <= 0);
    if (free >= 0) { paint(free, type, txt); slots[free].t = (ms || DUR[type]) / 1000; return; }
    // مفيش مكان: رسالة أهم بتحل محل الأقل أهمية
    let low = slots[1].pri < slots[0].pri ? 1 : 0;
    if ((PRI[type] || 0) > slots[low].pri) { paint(low, type, txt); slots[low].t = (ms || DUR[type]) / 1000; return; }
    if (NQ.length < 3) NQ.push({ type, txt, ms });
  };

  /** شاشة كاملة: من زرار أو مفتاح V. لو الـ iframe مانع، بنحاول من جوه نفس اللمسة. */
  UI.toggleFull = function () {
    const d = document;
    const cur = d.fullscreenElement || d.webkitFullscreenElement;
    try {
      if (cur) { const ex = d.exitFullscreen || d.webkitExitFullscreen; if (ex) ex.call(d); return; }
      const el = d.documentElement;
      const req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
      if (!req) { UI.msg('المتصفح ده مش بيدعم الشاشة الكاملة', 2600); return; }
      const pr = req.call(el, { navigationUI: 'hide' });
      if (pr && pr.catch) pr.catch(function () { UI.msg('الشاشة الكاملة متقفولة هنا — افتح اللعبة في تاب لوحدها', 3200); });
    } catch (e) { UI.msg('الشاشة الكاملة مش متاحة هنا', 2600); }
  };

  /** رجّعني للطريق: بتلاقي أول دالة نقل متاحة وبتناديها. مفيش دالة = رسالة واضحة، مش زرار ميّت. */
  UI.rescue = function () {
    const g = CT.game;
    const fns = [CT.rescue, g && g.rescue, g && g.recover, CT.world && CT.world.rescue];
    for (let i = 0; i < fns.length; i++) {
      const f = fns[i];
      if (typeof f !== 'function') continue;
      let ok = false;
      try { ok = f.call(i === 0 ? CT : (i === 3 ? CT.world : g)) !== false; } catch (e) { ok = false; }
      if (ok) { UI._offT = 0; const b = $('btnRescue'); if (b) b.classList.add('hidden'); UI.notify('success', 'رجّعتك للطريق', 2200); return true; }
    }
    UI.notify('warn', 'الرجوع للطريق لسه مش موصول في النسخة دي', 3000);
    return false;
  };

  /** العربية برّه الأسفلت؟ المصدر هو خريطة اللعبة نفسها (zone.road). */
  const offRoad = c => {
    try { const z = M.zone(c.x, c.z); return !!(z && z.road === false); } catch (e) { return false; }
  };

  UI.msg = function (t, ms) { UI.notify('info', t, ms); };
  UI.clearMsgs = function () { NQ.length = 0; slots.forEach((s, i) => clearSlot(i)); };
  /** تلميح بيظهر مرة واحدة في عمر اللعبة */
  UI.hint = function (key, txt) {
    const H = SV.profile.hints = SV.profile.hints || {};
    if (H[key]) return false;
    H[key] = 1; SV.commit && SV.commit();
    UI.notify('info', txt, 3200); return true;
  };
  UI.say = function (t, who, bad) { const b = $('bubble'); b.textContent = (who ? who + ': ' : '') + t; b.style.opacity = 1; b.classList.toggle('bad', !!bad); bubT = 4.5; A.duck(true); };
  UI.dispute = function (fare, tip, gr, s2) {
    G.paused = true; A.sfx('buzz');
    const pt = G.ptype, root = $('screens');
    root.innerHTML = panel(pt.nm, '<div class="krow"><span>' + U.pick(pt.dp) + '</span></div><div class="krow"><span>العداد</span><b>' + fare + ' ج.م</b></div>',
      { back: false, cls: 'center', dim: true, footer: btn('dA', 'تمام، اتفضل (-٣٠٪)') + btn('dH', 'العداد مش بيغلط', 'primary') });
    root.classList.remove('hidden'); document.body.classList.add('menu');
    const done = () => { root.classList.add('hidden'); root.innerHTML = ''; document.body.classList.remove('menu'); G.paused = false; };
    ACT.dA = () => { done(); G.finish(Math.round(fare * .7), tip, gr, s2); };
    ACT.dH = () => { done(); if (Math.random() < .5) G.finish(fare, tip, gr, s2); else { UI.say('مش هدفع حاجة!', pt.nm); UI.msg('الراكب مشي من غير ما يدفع', 3000); G.newJob(); } };
  };

  // ---------- شاشة اللعب (HUD) ----------
  const setT = (id, t) => { if (UI.cache[id] !== t) { UI.cache[id] = t; $(id).textContent = t; } };
  const setH = (id, h) => { const k = 'h' + id; if (UI.cache[k] !== h) { UI.cache[k] = h; $(id).innerHTML = h; } };
  UI.resetHud = function () { UI.cache = {}; UI.route = null; UI.routeT = 0; };
  const arrow = tg => {
    const c = G.car; let a = Math.atan2(tg.x - c.x, -(tg.z - c.z)) - c.h; a = Math.atan2(Math.sin(a), Math.cos(a));
    return '<span class="navar" style="transform:rotate(' + Math.round(a * 180 / Math.PI) + 'deg)">' + I('nav', 16) + '</span>';
  };
  UI.hud = function (dt) {
    if (!G.running) return; const p = SV.profile, c = G.car;
    for (let i = 0; i < 2; i++) { const sl = slots[i]; if (sl.t > 0 && (sl.t -= dt) <= 0) clearSlot(i); }
    pump();
    if (bubT > 0 && (bubT -= dt) <= 0) { $('bubble').style.opacity = 0; A.duck(false); }
    // عدّاد الفلوس بيعدّ تصاعدي في ٦٠٠ مللي
    const mc = UI.cache.money;
    if (mc === undefined || Math.abs(mc - p.money) > 0.5) {
      if (mc === undefined) UI.cache.money = p.money;
      else { const d = p.money - mc, st = Math.min(1, dt / .6 * 3); UI.cache.money = Math.abs(d) < 1 ? p.money : mc + d * st; }
    } else UI.cache.money = p.money;
    setT('vMoney', U.fmtMoney(UI.cache.money || 0));
    const fw = Math.round(G.fuel) + '%'; if (UI.cache.fuel !== fw) { UI.cache.fuel = fw; $('vFuel').style.width = fw; $('vFuel').classList.toggle('low', G.fuel < 18); }
    setT('vSpeed', Math.round(Math.abs(c.v) * 3.6));
    setH('vTurbo', I('bolt', 13) + ' ' + Math.round(G.turbo) + (G.dmg > .25 ? ' · ' + Math.round(G.dmg * 100) + '%' : ''));
    setH('vLvl', I('star', 13) + ' ' + p.lvl);
    let info = '', tg = null;
    if (G.mode === 'race' && G.race) {
      const r = G.race; tg = r.gates[(r.k + 1) % r.gates.length];
      info = r.s === 'count' ? 'استعد…' : 'لفة ' + r.lap + '/' + r.laps + ' · مركز ' + G.racePos() + '/4 · ' + Math.floor(r.t / 60) + ':' + String(Math.floor(r.t % 60)).padStart(2, '0');
    } else if (G.jobState === 'idle' && G.mode === 'free' && G.pax && G.pax.length) {
      // لعب حر: مفيش أي كارت — الزبون نفسه عليه ماركر على الأسفلت ودبوس فوقه
      info = '';
      const nb = G.nearPax; if (nb) tg = { x: nb.o.g.position.x, z: nb.o.g.position.z };
    } else if (G.jobState === 'idle' && G.spot) { tg = G.spot; info = (innerWidth < 480 ? 'زبون ' : 'زبون مستنيك · ') + Math.round(Math.hypot(tg.x - c.x, tg.z - c.z)) + 'م ' + arrow(tg); }
    else if (G.mode === 'missions' && CT.SYS && CT.SYS.objective && CT.SYS.objective()) { tg = CT.SYS.objective(); info = ''; }   // سطر المهمة في hTask بس، مش مرتين
    else if (G.jobState === 'idle') { info = ''; }
    else if (G.dest) { tg = G.dest; info = G.dest.n + ' · العداد ' + G.meter() + ' ج.م · ' + Math.max(0, Math.ceil(G.tLeft)) + 'ث · ' + Math.round(Math.hypot(tg.x - c.x, tg.z - c.z)) + 'م ' + arrow(tg); }
    setH('vInfo', info);
    const ip = $('vInfo').parentNode; if (ip) ip.classList.toggle('empty', !info);
    const cb = $('hCombo'); cb.classList.toggle('hidden', G.comboT <= 0);
    if (G.comboT > 0) {
      const n = Math.max(1, G.combo), lab = n <= 1 ? 'دريفت!' : n <= 3 ? 'دريفت جامد!' : '×' + n;
      setH('hCombo', I('flame') + ' ' + lab + ' · ' + G.comboT.toFixed(1) + 'ث');
      if (UI.cache.combo !== n) { UI.cache.combo = n; cb.classList.remove('pulse'); void cb.offsetWidth; cb.classList.add('pulse'); }
    }
    // متابع المهمات
    const mi = G.activeMission(), tk = $('hTask');
    tk.classList.remove('pax');
    if (G.shift) { tk.classList.remove('hidden'); $('hTask').innerHTML = I('taxi') + ' وردية · باقي ' + G.shift.left + ' ركاب · ' + Math.floor(G.shift.t / 60) + ':' + String(Math.floor(G.shift.t % 60)).padStart(2, '0'); }
    else if (G.mode === 'missions' && CT.SYS && CT.SYS.hud) { const h = CT.SYS.hud; tk.classList.remove('hidden');
      $('hTask').innerHTML = I('list') + ' ' + esc(h.title) + ' · ' + esc(h.objective || '') + (h.distance ? ' · ' + h.distance + ' م' : '') + (h.timeLeft != null ? ' · ' + Math.ceil(h.timeLeft) + ' ث' : '') + (h.steps > 1 ? ' · ' + h.step + '/' + h.steps : ''); }
    else if (G.mode === 'free' && G.jobState === 'idle' && G.pax && G.pax.length) {
      const c0 = G.car, rows = G.pax.filter(q => !q.got).map(q => ({ q, d: Math.hypot(q.o.g.position.x - c0.x, q.o.g.position.z - c0.z) })).sort((a, b) => a.d - b.d);
      const touch = document.body.classList.contains('touch');
      tk.classList.add('pax'); tk.classList.remove('hidden');
      // على الموبايل اللوحة مقفولة في شريط صغير وبتتفتح باللمس، عشان ما تغطيش الكادر
      tk.classList.toggle('open', !touch || !!UI.paxOpen);
      const near = rows.length ? Math.round(rows[0].d) + ' م' : '';
      tk.innerHTML = '<span class="paxbar">' + I('user') + ' <b>' + rows.length + '</b> زبون' + (near ? ' · أقرب ' + near : '') +
        (touch ? ' <i class="paxcaret">' + (UI.paxOpen ? '▴' : '▾') + '</i>' : '') + '</span>' +
        '<span class="paxbody"><span class="paxh">اختار زبون — قرّب منه ودوس ' + (touch ? 'على الكارت' : kbd('F')) + '</span>' +
        rows.map((r, i) => '<span class="paxrow' + (i === 0 ? ' near' : '') + '">' + (i + 1) + '. ' + esc(r.q.dest.n) + ' · ' + Math.round(r.d) + ' م</span>').join('') + '</span>';
    }
    else { tk.classList.add('hidden'); }
    const pr = $('prompt'); const ptxt = G.pur ? I('siren') + ' مطاردة! ' + Math.ceil(G.pur.t) + 'ث · ابعد 180م لمدة 8ث' : G.near ? I('warn') + ' لجنة قدامك — وقّف جوه الصندوق 3 ثواني' : '';
    if (UI.cache.prompt !== ptxt) { UI.cache.prompt = ptxt; pr.innerHTML = ptxt; }
    $('siren').className = G.pur ? 'on' : '';
    // زرار «رجّعني للطريق»: بيظهر لما العربية تفضل برّه الأسفلت ٤ ثواني متواصلة
    const rb = $('btnRescue');
    if (rb) {
      UI._offT = (!G.paused && offRoad(c)) ? (UI._offT || 0) + dt : 0;
      const show = UI._offT >= 4;
      if (rb.classList.contains('hidden') === show) rb.classList.toggle('hidden', !show);
    }
    G.tgt = tg;
  };
  /** الخريطة الصغيرة: رادار بيلف مع اتجاهك + خط المسار على الشوارع */
  UI.minimap = function (t) {
    if (!G.running) return; const cv = $('mm'), c = cv.getContext('2d'), R2 = 75, k = UI.mmK || .2, car = G.car;
    c.clearRect(0, 0, 150, 150); c.save(); c.beginPath(); c.arc(R2, R2, R2, 0, CT.TAU); c.clip(); c.fillStyle = '#0d2a33'; c.fillRect(0, 0, 150, 150);
    const ch = Math.cos(car.h), sh = Math.sin(car.h), P = (x, z) => { const dx = x - car.x, dz = z - car.z; return [R2 + (dx * ch + dz * sh) * k, R2 - (dx * sh - dz * ch) * k]; };
    c.lineCap = 'round'; c.strokeStyle = '#2b3d46'; c.fillStyle = '#10343f';
    for (const e of M.edges) {
      if (Math.abs(e.x1 - car.x) > 420 && Math.abs(e.x2 - car.x) > 420) continue; if (Math.abs(e.z1 - car.z) > 420 && Math.abs(e.z2 - car.z) > 420) continue;
      const a = P(e.x1, e.z1), b = P(e.x2, e.z2); c.lineWidth = e.kind === 'corniche' ? 4 : e.kind === 'avenue' || e.kind === 'bridge' ? 3 : 1.6;
      c.strokeStyle = e.kind === 'corniche' ? '#4a6a78' : e.kind === 'avenue' || e.kind === 'bridge' ? '#3d5560' : '#2b3d46'; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    }
    const tg = G.tgt;
    if (tg && G.mode !== 'race') {                                   // خط المسار على الشوارع
      if (t - UI.routeT > 2.5) { UI.routeT = t; const a = M.nearestNode(car.x, car.z), b = M.nearestNode(tg.x, tg.z); UI.route = M.path(a, b); }
      if (UI.route && UI.route.length) { c.strokeStyle = G.jobState === 'idle' ? '#ffc800' : '#2ecc40'; c.lineWidth = 3; c.beginPath(); let q = P(car.x, car.z); c.moveTo(q[0], q[1]); UI.route.forEach(n => { q = P(n.x, n.z); c.lineTo(q[0], q[1]); }); q = P(tg.x, tg.z); c.lineTo(q[0], q[1]); c.stroke(); }
    }
    const pin = (x, z, col, r) => { let q = P(x, z); const dx = q[0] - R2, dy = q[1] - R2, d = Math.hypot(dx, dy); if (d > R2 - 6) q = [R2 + dx / d * (R2 - 6), R2 + dy / d * (R2 - 6)]; c.fillStyle = col; c.beginPath(); c.arc(q[0], q[1], r, 0, CT.TAU); c.fill(); };
    W.stations.forEach(s => pin(s.x, s.z, '#e33', 3)); pin(W.shop.x, W.shop.z, '#1976d2', 3.5); W.cps.forEach(cp => pin(cp.x, cp.z, cp.done ? '#555' : '#39f', 3));
    if (tg) pin(tg.x, tg.z, G.mode === 'race' ? '#2ecc40' : G.jobState === 'idle' ? '#ffc800' : '#2ecc40', 5);
    if (G.race) G.race.ai.forEach(a => pin(a.x, a.z, '#f55', 3));
    c.restore(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(R2, R2 - 8); c.lineTo(R2 - 6, R2 + 6); c.lineTo(R2 + 6, R2 + 6); c.fill();
  };
})(window.CT);
