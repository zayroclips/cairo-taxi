// الشاشات: إيقاف مؤقت + إعدادات + تحكم + عن اللعبة + تصدير/استيراد الحفظ (من 3.1.0: ui.js)
const SAVE_PREFIX = 'cairo-taxi4.';

export function createScreens(opts) {
  const box = document.getElementById('screen');
  const body = box && box.querySelector('.sbody');
  let open = null;

  function keys() {
    try { return Object.keys(localStorage).filter((k) => k.startsWith(SAVE_PREFIX)); } catch (e) { return []; }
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
        for (const k in d.keys) if (k.startsWith(SAVE_PREFIX)) localStorage.setItem(k, d.keys[k]);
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

  function render(name) {
    if (!body) return;
    if (name === 'pause') {
      body.innerHTML = '<div class="stitle">وقفة</div>' +
        '<button class="sbtn primary" data-act="resume">كمّل</button>' +
        '<button class="sbtn" data-act="settings">الإعدادات</button>' +
        '<button class="sbtn" data-act="rescue">استعادة العربية</button>' +
        '<button class="sbtn" data-act="controls">التحكم</button>' +
        '<button class="sbtn" data-act="about">عن اللعبة</button>' +
        '<button class="sbtn" data-act="main">رجوع للبداية</button>';
    } else if (name === 'settings') {
      body.innerHTML = '<div class="stitle">الإعدادات</div>' +
        volRow('master', 'الصوت العام') + volRow('engine', 'الموتور') + volRow('radio', 'الراديو') +
        '<div class="srow"><b>الجودة</b><span class="seg">' +
        (opts.qualities || []).map((q) => '<button data-q="' + q.k + '" class="' + (q.k === opts.quality() ? 'on' : '') + '">' + q.label + '</button>').join('') +
        '</span></div>' +
        '<div class="srow"><b>الوقت</b><span class="seg">' +
        [['morning', 'صباح'], ['noon', 'ظهر'], ['sunset', 'غروب'], ['dusk', 'مغرب'], ['night', 'ليل']].map(([k, l]) => '<button data-t="' + k + '" class="' + (k === opts.time() ? 'on' : '') + '">' + l + '</button>').join('') +
        '</span></div>' +
        '<div class="srow"><b>الحفظ</b><span class="seg"><button data-act="export">تصدير</button><button data-act="import">استيراد</button></span></div>' +
        '<button class="sbtn" data-act="back">رجوع</button>';
    } else if (name === 'controls') {
      body.innerHTML = '<div class="stitle">التحكم</div>' +
        '<div class="srow"><b>بنزين</b><span>W / ▲</span></div>' +
        '<div class="srow"><b>فرامل ورجوع</b><span>S / ▼</span></div>' +
        '<div class="srow"><b>توجيه</b><span>A D / ◀ ▶</span></div>' +
        '<div class="srow"><b>فرامل يد / دريفت</b><span>Space / فرامل يد</span></div>' +
        '<div class="srow"><b>تربو</b><span>Shift / T</span></div>' +
        '<div class="srow"><b>كلاكس</b><span>H</span></div>' +
        '<div class="srow"><b>كاميرا</b><span>C</span></div>' +
        '<div class="srow"><b>الخريطة</b><span>G</span></div>' +
        '<div class="srow"><b>كتم الصوت</b><span>M</span></div>' +
        '<div class="srow"><b>استعادة العربية</b><span>R</span></div>' +
        '<div class="srow"><b>إيقاف</b><span>Esc</span></div>' +
        '<div class="srow"><b>على الموبايل</b><span>أزرار على الشاشة</span></div>' +
        '<button class="sbtn" data-act="back">رجوع</button>';
    } else if (name === 'about') {
      body.innerHTML = '<div class="stitle">تاكسي القاهرة 4.0</div>' +
        '<div class="srow"><b>المحرك</b><span>Babylon.js + Rapier</span></div>' +
        '<div class="srow"><b>النسخة</b><span>' + (opts.build ? opts.build() : '') + '</span></div>' +
        '<div class="srow"><b>الدمج</b><span>أنظمة 3.1.0 على محرك 4.0</span></div>' +
        '<div class="srow"><b>الصور والأصوات</b><span>مولّدة داخليًا، بلا ملفات خارجية</span></div>' +
        '<div class="srow"><b>بيانات الخريطة</b><span>© مساهمو OpenStreetMap</span></div>' +
        '<div class="srow"><b>الرخصة</b><span>ODbL 1.0 — openstreetmap.org/copyright</span></div>' +
        '<button class="sbtn" data-act="back">رجوع</button>';
    }
    if (box) box.hidden = false;
    open = name;
    if (opts.onPauseChange) opts.onPauseChange(true);
  }

  function close() { if (box) box.hidden = true; open = null; if (opts.onPauseChange) opts.onPauseChange(false); }

  if (box) {
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) { if (e.target === box) close(); return; }
      const act = b.dataset.act;
      if (b.dataset.q) { opts.onQuality(b.dataset.q); render('settings'); return; }
      if (b.dataset.t) { opts.onTime(b.dataset.t); render('settings'); return; }
      if (act === 'resume' || act === 'back') { if (open === 'settings' || open === 'controls' || open === 'about') { if (act === 'back') render('pause'); } else close(); return; }
      if (act === 'rescue') { if (opts.onRescue) opts.onRescue(); close(); return; }
      if (act === 'settings') { render('settings'); return; }
      if (act === 'controls') { render('controls'); return; }
      if (act === 'about') { render('about'); return; }
      if (act === 'export') { exportSave(); return; }
      if (act === 'import') {
        const inp = document.createElement('input');
        inp.type = 'file'; inp.accept = '.json,application/json';
        inp.onchange = () => { if (inp.files && inp.files[0]) importSave(inp.files[0]); };
        inp.click(); return;
      }
      if (act === 'main') { close(); if (opts.onReset) opts.onReset(); return; }
    });
    box.addEventListener('input', (e) => {
      const r = e.target.closest('input[type=range]');
      if (r && r.dataset.vol && opts.audio) opts.audio.setVolume(r.dataset.vol, parseFloat(r.value));
    });
  }

  addEventListener('keydown', (e) => {
    if (e.code === 'Escape') { if (open) close(); else render('pause'); }
  });

  return { open: render, close, isOpen: () => !!open };
}
