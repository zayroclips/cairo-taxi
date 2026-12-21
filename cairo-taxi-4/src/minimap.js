// خريطة مصغّرة: الشوارع والتقاطعات + العربية واتجاهها + الهدف + محطات البنزين
// بتتفتح كبيرة بـM أو بزرار على الشاشة. الرسم كله 2D على كانفس، بيتحدث 8 مرات في الثانية.
import { STREETS, AREA, SQUARE, streetAt } from './city.js';
import { roadRoute, nextWaypoint } from './route.js';   // b1127: مسار الملاحة
import { t as tr, isEn, num } from './i18n.js';
const streetLabel = s => s ? (isEn() ? s.en : s.ar) : '';

export function createMinimap(opts) {
  const { taxi, jobs, eco } = opts;
  const poi = opts.pois || null;   /* b496: الأماكن الثابتة (مترو/مطاعم/فنادق/…) */
  const cv = document.createElement('canvas');
  cv.id = 'ct4map';
  let g = cv.getContext('2d');
  let big = false, lastDraw = 0, dpr = 1;
  // خريطة ثابتة متخزّنة: الشوارع والميدان وأسماء الشوارع بتترسم مرة واحدة في
  // كانفس منفصل، وكل إطار = drawImage واحد + العناصر المتحركة فوقه
  const stCv = document.createElement('canvas');
  const stx = stCv.getContext('2d');
  let stale = true;
  document.addEventListener('ct4:lang', () => {
    btn.textContent = tr(big ? 'قفل الخريطة' : 'خريطة');
    closeX.setAttribute('aria-label', tr('قفل الخريطة'));
    menuBtn.textContent = isEn() ? 'Main menu' : 'القائمة الرئيسية';
    recenter.textContent = isEn() ? 'Back to my car' : 'رجّعني لمكاني';
    stale = true; draw(true);
  });
  const withCtx = (ctx, fn) => { const prev = g; g = ctx; try { fn(); } finally { g = prev; } };
  // view: مركز الكادر بالعالم + زوم (0.75× = الخريطة كلها)
  let zoom = 1, viewX = null, viewZ = null;
  const hiddenTypes = new Set();
  let selPoi = null;
  const ZOOM_MIN = 0.75, ZOOM_MAX = 3;
  const MAP_TOP = 62;   // تحت سهم اتجاه الهدف اللي في الركن الشمال

  cv.id = 'ct4map';
  cv.style.cssText = 'position:fixed;left:calc(12px + env(safe-area-inset-left,0px));top:258px;z-index:22;border-radius:12px;box-sizing:border-box;' +
    'background:rgba(6,14,20,.97);border:1px solid rgba(120,190,255,.28);box-shadow:0 6px 18px rgba(0,0,0,.4);' +
    'pointer-events:none;touch-action:none;transition:width .18s,height .18s,top .18s,right .18s';
  document.body.appendChild(cv);

  // زرار الفتح/القفل: جوّه لوحة الأزرار تحت (مش عايم فوق الخريطة أو على العدّاد)
  const btn = document.createElement('button');
  btn.id = 'ct4mapbtn';
  btn.className = 'k wide';
  btn.textContent = tr('خريطة');
  const padHost = document.querySelector('#controls .pad.right');
  if (padHost) padHost.appendChild(btn); else document.body.appendChild(btn);
  btn.onclick = () => toggle();

  // خلفية شفافة: أي لمسة برّه لوحة الخريطة بتقفلها (المالك كان بيتحبس في الخريطة على الموبايل)
  const back = document.createElement('div');
  back.id = 'ct4mapback';
  back.style.cssText = 'position:fixed;inset:0;z-index:21;background:rgba(0,0,0,.35);display:none';
  back.onclick = () => { if (big) toggle(false); };
  document.body.appendChild(back);

  // X واضح فوق يمين لوحة الخريطة الكبيرة
  const closeX = document.createElement('button');
  closeX.id = 'ct4mapx';
  closeX.textContent = '✕';
  closeX.setAttribute('aria-label', tr('قفل الخريطة'));
  closeX.style.cssText = 'position:fixed;z-index:24;display:none;width:46px;height:46px;border-radius:50%;' +
    'background:rgba(20,26,34,.96);border:2px solid rgba(255,255,255,.55);color:#fff;font:700 22px system-ui;' +
    'line-height:1;box-shadow:0 4px 14px rgba(0,0,0,.5);cursor:pointer';
  closeX.onclick = () => toggle(false);
  document.body.appendChild(closeX);

  /* b472 (المالك): الخريطة الكبيرة كان ليها «قفل» بس — مفيش منها طريق للقائمة الرئيسية.
     زرار تحت اللوحة، بيقفل الخريطة وبيفتح اللوبي. */
  const menuBtn = document.createElement('button');
  menuBtn.id = 'ct4mapmenu';
  menuBtn.textContent = isEn() ? 'Main menu' : 'القائمة الرئيسية';
  menuBtn.style.cssText = 'display:none;flex:1 1 auto;height:40px;white-space:nowrap;font-size:11.5px;border-radius:22px;pointer-events:auto;' +
    'background:rgba(20,26,34,.96);border:1px solid rgba(255,255,255,.5);color:#fff;font:700 12.5px Cairo,system-ui;cursor:pointer';
  menuBtn.onclick = () => { toggle(false); try { if (opts.onMainMenu) opts.onMainMenu(); } catch (e) {} };
  document.body.appendChild(menuBtn);

  /* b496 (المالك): «رجّعني لمكاني» — بعد ما اللاعب يكبّر ويسحب، زرار واحد بيرجّعه
     للخريطة كلها ومن مكانه. */
  const recenter = document.createElement('button');
  recenter.id = 'ct4maprec';
  recenter.textContent = isEn() ? 'Back to my car' : 'رجّعني لمكاني';
  recenter.style.cssText = 'display:none;flex:1 1 auto;height:40px;white-space:nowrap;font-size:11.5px;border-radius:22px;pointer-events:auto;' +
    'background:rgba(20,26,34,.96);border:1px solid rgba(120,190,255,.6);color:#dff0ff;' +
    'font:700 12.5px Cairo,system-ui;cursor:pointer';
  recenter.onclick = () => { viewX = null; viewZ = null; zoom = 1; stale = true; draw(true); };
  document.body.appendChild(recenter);
  /* b1127 (الإدارة/مينا): الزرارين كانوا جوّه الدليل (overflow:hidden) وبعدين جوّه
     legendFoot — وبرضه الضغط بيروح على #ct4mapback. الحل النهائى: شريط مستقل فى
     الـbody بـz-index 30، مش جوّه أى عنصر بيتغطى ولا بيتقص. */
  const mapFoot = document.createElement('div');
  mapFoot.id = 'ct4mapfoot';
  mapFoot.style.cssText = 'position:fixed;z-index:30;display:none;gap:8px;pointer-events:auto';
  document.body.appendChild(mapFoot);


  /* b496 (المالك): دليل الخريطة — قسم «على الطريق» وقسم «الأماكن» بعدد كل فئة،
     والضغط على فئة أماكن بيخفيها أو يظهرها على الخريطة. */
  const legend = document.createElement('div');
  legend.id = 'ct4maplegend';
  legend.style.cssText = 'position:fixed;z-index:23;display:none;box-sizing:border-box;' +
    'background:#081018;border:1px solid rgba(120,190,255,.35);border-radius:12px;padding:7px 10px 6px;display:flex;flex-direction:column;gap:0;overflow:hidden;' +
    'color:#e6f2ff;font:600 11px Cairo,system-ui,Tahoma;direction:rtl;text-align:right;-webkit-overflow-scrolling:touch;line-height:1.08';
  document.body.appendChild(legend);
  const legendBody = document.createElement('div');
  legendBody.style.cssText = 'flex:1 1 0;overflow-y:auto;overscroll-behavior:contain;min-height:0;padding-bottom:4px';
  const legendFoot = document.createElement('div');
  /* b562 (مينا): الزرارين كانوا في مسار الصفحة تحت الكانفس و#top — باينين في الهيدر
     ومش بيستجيبوا للضغط (elementFromPoint كان بيرجّع #game و#top). بقوا مخفيين لحد ما
     الخريطة تتفتح، وساعتها بيقعدوا في فوتر ثابت فوق كل حاجة. */
  legendFoot.style.cssText = 'position:relative;z-index:2;margin-top:auto;flex:0 0 auto;display:flex;gap:8px;pointer-events:auto';

  function rowHTML(color, glyph, label, extra) {
    return '<span style="display:inline-flex;align-items:center;gap:5px">' +
      '<span style="flex:0 0 13px;width:13px;height:13px;border-radius:50%;background:' + color + ';color:#06131c;' +
      'font:900 9px Tahoma,Arial;display:inline-flex;align-items:center;justify-content:center">' + glyph + '</span>' +
      '<span style="white-space:nowrap">' + label + (extra == null || extra === '' ? '' : ' <span style="opacity:.85;font-variant-numeric:tabular-nums">' + num(extra) + '</span>') + '</span></span>';
  }
  const swatch = (color) => '<span style="flex:0 0 16px;width:16px;height:10px;border-radius:2px;background:' + color + '"></span>';

  function buildLegend() {
    const EN = isEn();
    const people = (jobs && jobs.waiting) ? (jobs.waiting() || []).length : 0;
    const stN = (eco && eco.stations) ? eco.stations.length : 0;
    const goalOn = !!(jobs && jobs.goal && jobs.goal());
    let h = '';
    h += '<div style="font:800 11px Cairo,system-ui;color:#9fd0f0;margin:0 0 2px">' + (EN ? 'On the road' : 'على الطريق') + '</div>';
    h += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:1px 8px">';
    h += '<div>' + rowHTML('#ff5a3c', '▲', EN ? 'You · taxi' : 'أنت · التاكسي') + '</div>';
    h += '<div>' + rowHTML('#5ce1ff', '●', EN ? 'Passenger waiting' : 'راكب مستني', people) + '</div>';
    h += '<div>' + rowHTML('#FFC800', '◆', EN ? 'Trip target' : 'مكان المشوار', goalOn ? '✓' : '—') + '</div>';
    h += '<div>' + rowHTML('#1fbf6b', 'ب', EN ? 'Fuel station' : 'محطة بنزين', stN) + '</div>';
    /* b523 (صوفيا/المالك): الألوان الأربعة في صف واحد رفيع بدل ٤ صفوف — الدليل بقى يدخل كامل. */
    h += '<div style="grid-column:1 / -1;display:flex;align-items:center;gap:7px;font-size:10px;white-space:nowrap">';
    h += swatch('rgba(32,183,176,.95)') + '<span>' + (EN ? 'Corniche' : 'الكورنيش') + '</span>';
    h += swatch('rgba(240,201,58,.95)') + '<span>' + (EN ? 'Main' : 'شارع رئيسي') + '</span>';
    h += swatch('rgba(168,148,104,.95)') + '<span>' + (EN ? 'Square' : 'ميدان') + '</span>';
    h += swatch('#1b6fa8') + '<span>' + (EN ? 'Nile' : 'النيل') + '</span>';
    h += '</div>';
    h += '</div>';
    if (poi && poi.list && poi.list.length) {
      h += '<div style="font:800 11.5px Cairo,system-ui;color:#9fd0f0;margin:5px 0 3px">' +
        (EN ? 'Places · tap to hide or show' : 'الأماكن — دوس عشان تخفيها أو تظهرها') + '</div>';
      h += '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:1px 6px">';
      for (const k in poi.types) {
        const n = poi.count(k);
        if (!n) continue;
        const t = poi.types[k];
        const off = hiddenTypes.has(k);
        h += '<div data-poi-type="' + k + '" style="cursor:pointer;opacity:' + (off ? '.42' : '1') + '">' +
          rowHTML(t.color, t.glyph, (EN ? t.en : t.ar), n) + '</div>';
      }
      h += '</div>';
    }
    legendBody.innerHTML = h;
    legend.innerHTML = ''; legend.appendChild(legendBody); legend.appendChild(legendFoot);
    for (const el of legendBody.querySelectorAll('[data-poi-type]')) {
      el.onclick = () => {
        const k = el.getAttribute('data-poi-type');
        if (hiddenTypes.has(k)) hiddenTypes.delete(k); else hiddenTypes.add(k);
        selPoi = null;
        stale = true; draw(true);
        buildLegend();
      };
    }
  }

  function sizeFor() {
    const vw = Math.min(window.innerWidth, window.innerHeight);
    /* b468 (المالك): ٩٢ بكسل كانت بتعرض المدينة كلها في ٩٢ بكسل — مستحيل تبان خريطة.
       ١٣٢ على الموبايل و١٥٦ على الديسكتوب، والـdpr لحد ٢٫٥ عشان الخطوط تفضل حادة. */
    const s = big ? Math.round(Math.min(vw * 0.70, window.innerHeight * 0.35)) : (window.innerWidth < 520 ? 99 : 117);
    return s;
  }

  function resize() {
    stale = true;
    let s = sizeFor();
    /* b640 (مينا): الدليل وأزراره كانوا بينزلوا على بلوك #controls ويغطّوا الفرامل/الكلاكس/التيربو.
       بنقيس حد البلوك العلوي، ولو اللوحة + الدليل مش داخلين فوقه بنصغّر اللوحة. */
    const ctrlTop = (() => { try { const c = document.querySelector('#controls'); const r = c && c.getBoundingClientRect(); return (r && r.height > 8) ? Math.round(r.top) : window.innerHeight - 16; } catch (e) { return window.innerHeight - 16; } })();
    const LEG_MIN = 200;
    const MAP_TOP_MIN = 200;   // b649: اللوحة متنزلش فوق بادج المشاوير في الهيدر
    /* الأول بنطلّع اللوحة لفوق بدل ما نصغّرها؛ لو لسه مش داخلة نصغّر. */
    let mapTop = Math.max(8, Math.round((window.innerHeight - s) / 2));
    /* b662: الحساب ده للخريطة الكبيرة بس — كان بيرفع الميني-ماب من ١٣٢ لـ١٦٨ على ٣٦٠. */
    if (big) {
      mapTop = Math.max(8, Math.min(mapTop, ctrlTop - 16 - LEG_MIN - s));
      for (let i = 0; i < 10 && (mapTop + s + 8 + LEG_MIN > ctrlTop - 8 || mapTop < MAP_TOP_MIN); i++) { s = Math.max(168, s - 8); mapTop = Math.max(8, Math.min(Math.round((window.innerHeight - s) / 2), ctrlTop - 16 - LEG_MIN - s)); }
    }
    dpr = Math.min(2.5, window.devicePixelRatio || 1);
    cv.width = Math.round(s * dpr); cv.height = Math.round(s * dpr);
    cv.style.width = s + 'px'; cv.style.height = s + 'px';
    if (big) {
      const vw = Math.min(window.innerWidth, window.innerHeight);
      const top = mapTop;
      const left = Math.max(8, Math.round((window.innerWidth - s) / 2));
      /* ارتفاع الدليل = كل المساحة لحد ما فوق #controls، بين 96 و200 بكسل */
      const legH = Math.max(96, Math.min(210, (ctrlTop - 8) - (top + s + 8)));
      const footTop = top + s + 8 + legH - 48;
      cv.style.top = top + 'px';
      cv.style.left = left + 'px';
      cv.style.pointerEvents = 'auto';       // اللمس على اللوحة نفسها ميقفلش
      btn.textContent = tr('قفل الخريطة');
      back.style.display = 'block';
      closeX.style.display = 'block';
      closeX.style.top = (top + 8) + 'px';
      closeX.style.left = Math.min(window.innerWidth - 56, left + s - 54) + 'px';
      mapFoot.appendChild(recenter); mapFoot.appendChild(menuBtn);
      recenter.style.display = ''; menuBtn.style.display = '';
      mapFoot.style.display = 'flex';
      mapFoot.style.left = left + 'px';
      mapFoot.style.width = s + 'px';
      mapFoot.style.top = footTop + 'px';
      /* b1127 (مينا): «رجّعني لمكاني» و«القائمة الرئيسية» كانوا جوّه الدليل اللى عليه
         overflow:hidden — فلو الدليل قصير بيتقصّوا، والضغط بيروح على #ct4mapback
         (z-index 21) اللى تحتهم: «element was still obscured». بقوا ثابتين فوق
         الـoverlay بـz-index 25 ومش جوّه صندوق بيتقص. footTop كان محسوب ومش مستخدم. */
      legendFoot.style.position = 'fixed';
      legendFoot.style.zIndex = '25';
      legendFoot.style.top = footTop + 'px';
      legendFoot.style.left = left + 'px';
      legendFoot.style.width = s + 'px';
      buildLegend();
      legend.style.display = 'flex';   // b647: كان block فكان بيبطّل الفليكس ويزقّ الأزرار بره الدليل
      legend.style.left = left + 'px';
      legend.style.top = (top + s + 8) + 'px';
      legend.style.width = s + 'px';
      /* b650: الدليل بيقف شمال «دوس ▲» — ميلامسوش (حدّه اليمين 316، ودوس بيبدأ 324). */
      const gx = (() => { try { const g = document.getElementById('gashint'); if (!g || !g.classList.contains('on')) return 9999; const r = g.getBoundingClientRect(); return r.width ? Math.round(r.left) : 9999; } catch (e) { return 9999; } })();
      legend.style.left = Math.max(8, Math.min(left, gx - 8 - s)) + 'px';
      legend.style.height = legH + 'px';
      menuBtn.style.top = '';
    } else {
      cv.style.pointerEvents = 'none';
      back.style.display = 'none';
      closeX.style.display = 'none';
      legend.style.display = 'none';
      menuBtn.style.display = 'none'; recenter.style.display = 'none';
      mapFoot.style.display = 'none';
      legendFoot.style.position = ''; legendFoot.style.zIndex = ''; legendFoot.style.top = '';
      cv.style.top = MAP_TOP + 'px';
      cv.style.left = 'calc(12px + env(safe-area-inset-left,0px))';   // b696 (مينا): ١٠ → ١٢ صريحة
      btn.textContent = tr('خريطة');
    }
  }

  // لو الشاشة اتغيرت والخريطة مفتوحة، الكانفس لازم يتقاس من جديد (وإلا بيفضل بمقاسه القديم)
  try {
    window.addEventListener('resize', () => resize());
    window.addEventListener('orientationchange', () => setTimeout(() => resize(), 250));
  } catch (e) {}

  function toggle(v) {
    big = typeof v === 'boolean' ? v : !big;
    try { document.body.classList.toggle('mapbig', !!big); } catch (e) {}
    if (big) { viewX = null; viewZ = null; zoom = 1; }
    stale = true;
    resize();
    draw(true);
    // اللعبة بتوقف وهي مفتوحة، وبتكمل لما تتقفل
    if (opts.onOpen) opts.onOpen(big);
    return big;
  }

  // حدود العالم → إحداثيات الكانفس
  let sx = 1, sz = 1, ox = 0, oz = 0, W = 0, H = 0;
  let settle = null;
  const OVER_FRAC = 0.55;   // تجاوز مسموح أثناء السحب = ٥٥% من عرض اللوحة (سحب ١٥٠px ١:١ برضه)
  function mapBounds(k) {
    const halfW = W / (2 * k), halfH = H / (2 * k);
    return {
      halfW, halfH,
      cx0: (AREA.x0 + AREA.x1) / 2, cz0: (AREA.z0 + AREA.z1) / 2,
      minX: AREA.x0 + halfW, maxX: AREA.x1 - halfW,
      minZ: AREA.z0 + halfH, maxZ: AREA.z1 - halfH,
      fitsX: (AREA.x0 + halfW) > (AREA.x1 - halfW),
      fitsZ: (AREA.z0 + halfH) > (AREA.z1 - halfH)
    };
  }
  function clampView(b, allowOver) {
    const mx = allowOver ? (W / sx) * OVER_FRAC : 0;
    const mz = allowOver ? (H / sz) * OVER_FRAC : 0;
    const x = b.fitsX ? Math.max(b.cx0 - mx, Math.min(b.cx0 + mx, viewX)) : Math.max(b.minX - mx, Math.min(b.maxX + mx, viewX));
    const z = b.fitsZ ? Math.max(b.cz0 - mz, Math.min(b.cz0 + mz, viewZ)) : Math.max(b.minZ - mz, Math.min(b.maxZ + mz, viewZ));
    return { x, z };
  }
  // رجوع ناعم جوه الحدود بعد ما تسيب السحب
  function beginSettle() {
    const b = mapBounds(sx);
    const t = clampView(b, false);
    if (Math.abs(t.x - viewX) < 0.01 && Math.abs(t.z - viewZ) < 0.01) { settle = null; return; }
    const x0 = viewX, z0 = viewZ, t0 = performance.now();
    if (settle && settle.iv) clearInterval(settle.iv);
    const iv = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / 200);
      const e = 1 - Math.pow(1 - k, 3);
      viewX = x0 + (t.x - x0) * e; viewZ = z0 + (t.z - z0) * e;
      stale = true; draw(true);
      if (k >= 1) { clearInterval(iv); settle = null; viewX = t.x; viewZ = t.z; stale = true; draw(true); }
    }, 16);
    settle = { iv };
  }
  function fit() {
    W = cv.width; H = cv.height;
    const pad = big ? 20 * dpr : 3 * dpr;
    if (!big) {
      const k = Math.min((W - pad * 2) / 190, (H - pad * 2) / 190);
      const p = taxi.root.position;
      sx = k; sz = k;
      ox = W / 2 - p.x * k;
      oz = H / 2 - p.z * k;
      return;
    }
    // كبير: الخريطة كلها عند زوم 0.75، والكادر بيتحرك حوالين مركز محصور جوه حدود الخريطة
    const spanX = AREA.x1 - AREA.x0, spanZ = AREA.z1 - AREA.z0;
    const k0 = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanZ);
    const k = k0 * zoom;
    sx = k; sz = k;
    const cx0 = (AREA.x0 + AREA.x1) / 2, cz0 = (AREA.z0 + AREA.z1) / 2;
    if (viewX === null) viewX = cx0;
    if (viewZ === null) viewZ = cz0;
    // السحب 1:1 مع الماوس: العرض بيتحرك بنفس مسافة المؤشر بالظبط.
    // عشان ده يفضل صح عند حدود الخريطة كمان، أثناء السحب بنسمح بتجاوز (rubber band)
    // بمقدار ٥٥% من عرض اللوحة، وأول ما تسيب بيتزحلق راجع جوه الحدود.
    const b = mapBounds(k);
    if (!settle) {
      const allow = pointers.size > 0;
      const t = clampView(b, allow);
      viewX = t.x; viewZ = t.z;
    }
    ox = W / 2 - viewX * k;
    oz = H / 2 - viewZ * k;
  }
  const px = (x) => ox + x * sx;
  const pz = (z) => oz + z * sz;

  function road(s, alpha) {
    const w = Math.max(2 * dpr, s.w * sx);
    g.fillStyle = 'rgba(150,175,195,' + alpha + ')';
    if (s.axis === 'z') g.fillRect(px(s.c) - w / 2, pz(s.from), w, (s.to - s.from) * sz);
    else g.fillRect(px(s.from), pz(s.c) - w / 2, (s.to - s.from) * sx, w);
  }

  // مستطيل ليبل المحطة على الخريطة الكبيرة (بيتحسب مرة قبل رسم النصوص الثابتة)
  let stationBox = null;
  function boxHits(b, cx, cy, w, h) { return !(cx + w / 2 < b.x0 || cx - w / 2 > b.x1 || cy + h / 2 < b.y0 || cy - h / 2 > b.y1); }
  function stationLabelBox() {
    if (!big || !eco || !eco.stations || !eco.stations.length) return null;
    const p0 = taxi.root.position;
    let ni = 0, nd = Infinity;
    for (let i = 0; i < eco.stations.length; i++) {
      const d = Math.hypot(eco.stations[i].x - p0.x, eco.stations[i].z - p0.z);
      if (d < nd) { nd = d; ni = i; }
    }
    const st = eco.stations[ni];
    const sx0 = px(st.x), sz0 = pz(st.z), rr = 9 * dpr;
    const prevFont = g.font;
    g.font = '700 ' + Math.round(9.5 * dpr) + 'px system-ui,Tahoma';
    const tw = g.measureText(tr('محطة بنزين')).width;
    g.font = prevFont;
    return { x0: sx0 - rr - 2 * dpr, x1: sx0 + rr + 6 * dpr + tw + 4 * dpr, y0: sz0 - rr - 2 * dpr, y1: sz0 + rr + 2 * dpr };
  }

  function drawStatic() {
    stationBox = stationLabelBox();
    /* b468 (المالك): كانت خطوط على مستطيل أسود. دلوقتي: كتل المباني بين الشوارع بلون
       أفتح شوية، والشوارع فوقها — فالعين تقراها مدينة مش شبكة. */
    g.fillStyle = 'rgba(26,38,50,.96)';   /* b470: لون المدينة بدل الأسود — الكانفس مايفضلش فاضي */
    g.fillRect(0, 0, W, H);
    /* b496 (المالك): النيل مساحة مية أزرق واضح على شمال الخريطة — كان شريط متدرّج
       غامق وجانبه شريط أخضر فكان بيتقرا حدايقة مش نهر. */
    try {
      const nileX = px(-462);
      if (nileX > 0) {
        const gx0 = Math.max(0, px(AREA.x0)), gx1 = Math.min(W, nileX);
        if (gx1 > gx0) {
          const grad = g.createLinearGradient(gx0, 0, gx1, 0);
          grad.addColorStop(0, '#0c4368');
          grad.addColorStop(0.6, '#1669a2');
          grad.addColorStop(1, '#2b8cc4');
          g.fillStyle = grad;
          g.fillRect(gx0, 0, gx1 - gx0, H);
          // خط ضفة رفيع بلون رمل، مش شريط أخضر
          g.fillStyle = 'rgba(206,190,146,.9)';
          g.fillRect(gx1 - 1.5 * dpr, 0, 1.5 * dpr, H);
        }
      }
    } catch (e) {}
    /* b489 (المالك): الخريطة كانت مستطيلات رمادية وخطوط مستقيمة. بقت خريطة مدينة:
       كتل مباني بدرجات مختلفة، شوارع رئيسية أعرض وأفتح من الحواري، شريط أخضر
       الكورنيش على النيل، والميدان ساحة. */
    try {
      const xs = STREETS.filter((s) => s.axis === 'z').map((s) => s.c).sort((a, b) => a - b);
      const zs = STREETS.filter((s) => s.axis === 'x').map((s) => s.c).sort((a, b) => a - b);
      const SHADES = ['rgba(30,41,54,.96)', 'rgba(25,35,47,.96)', 'rgba(34,46,60,.96)', 'rgba(22,32,43,.96)'];
      for (let i = 0; i < xs.length - 1; i++) {
        for (let j = 0; j < zs.length - 1; j++) {
          const x0 = px(xs[i]), x1 = px(xs[i + 1]), z0 = pz(zs[j]), z1 = pz(zs[j + 1]);
          const w = x1 - x0, h = z1 - z0;
          if (w < 2 * dpr || h < 2 * dpr) continue;
          const k = (i * 7 + j * 13) % SHADES.length;
          g.fillStyle = SHADES[k];
          const ix = 1.6 * dpr, iy = 1.6 * dpr;
          if (g.roundRect) { g.beginPath(); g.roundRect(x0 + ix, z0 + iy, w - ix * 2, h - iy * 2, 2 * dpr); g.fill(); }
          else g.fillRect(x0 + ix, z0 + iy, w - ix * 2, h - iy * 2);
          // خط أفتح على حرف الكتلة — يفصل المباني عن الشارع
          g.strokeStyle = 'rgba(120,150,180,.22)';
          g.lineWidth = Math.max(1, dpr);
          g.strokeRect(x0 + ix, z0 + iy, w - ix * 2, h - iy * 2);
        }
      }
    } catch (e) {}
    /* b496 (المالك): ألوان الطرق حسب أهميتها — الكورنيش فيروزي، الشارع الرئيسي
       أصفر فاقع، والحواري رمادي غامق. اللاعب يقرا من اللون على طول إيه سريع
       وإيه حارة، من غير ما يقرا اسم. */
    const roadColor = (s) => (s.id === 'ns0' ? 'rgba(32,183,176,.95)' : (s.major ? 'rgba(240,201,58,.95)' : 'rgba(78,94,112,.95)'));
    for (const s of STREETS) {
      const base = Math.max(2 * dpr, s.w * sx);
      const w = s.major ? base : base * 0.72;
      g.fillStyle = 'rgba(10,17,24,.95)';
      if (s.axis === 'z') g.fillRect(px(s.c) - w / 2 - 1.6 * dpr, pz(s.from), w + 3.2 * dpr, (s.to - s.from) * sz);
      else g.fillRect(px(s.from), pz(s.c) - w / 2 - 1.6 * dpr, (s.to - s.from) * sx, w + 3.2 * dpr);
    }
    for (const s of STREETS) {
      const base = Math.max(2 * dpr, s.w * sx);
      const w = s.major ? base : base * 0.72;
      g.fillStyle = roadColor(s);
      if (s.axis === 'z') g.fillRect(px(s.c) - w / 2, pz(s.from), w, (s.to - s.from) * sz);
      else g.fillRect(px(s.from), pz(s.c) - w / 2, (s.to - s.from) * sx, w);
    }
    // ميدان التحرير: ساحة فاتحة بحلقة خضرا في النص
    try {
      /* b496 (المالك): الميدان بلون وشكل مختلف عن الكتل — رملية مدوّرة بحلقة زرع،
         مش مستطيل رمادي زي المباني. */
      const sqx = px(SQUARE.x0), sqz = pz(SQUARE.z0);
      const sqw = (SQUARE.x1 - SQUARE.x0) * sx, sqh = (SQUARE.z1 - SQUARE.z0) * sz;
      g.fillStyle = 'rgba(168,148,104,.95)';
      const rr2 = Math.min(sqw, sqh) * 0.18;
      if (g.roundRect) { g.beginPath(); g.roundRect(sqx, sqz, sqw, sqh, Math.max(2 * dpr, rr2)); g.fill(); }
      else g.fillRect(sqx, sqz, sqw, sqh);
      g.fillStyle = 'rgba(74,132,78,.98)';
      const rr = Math.min(sqw, sqh) * 0.34;
      g.beginPath();
      g.arc(sqx + sqw / 2, sqz + sqh / 2, Math.max(2 * dpr, rr), 0, Math.PI * 2);
      g.fill();
      // المسلة: علامة صغيرة ذهبية في مكانها جوه الميدان
      try {
        const ox2 = px(SQUARE.cx + 12), oz2 = pz(SQUARE.cz), rr3 = Math.max(2 * dpr, 3.2 * dpr);
        g.beginPath(); g.moveTo(ox2, oz2 - rr3); g.lineTo(ox2 + rr3 * 0.8, oz2 + rr3); g.lineTo(ox2 - rr3 * 0.8, oz2 + rr3);
        g.closePath(); g.fillStyle = 'rgba(240,214,140,.98)'; g.fill();
        g.lineWidth = 1 * dpr; g.strokeStyle = 'rgba(90,70,30,.9)'; g.stroke();
      } catch (e) {}
      g.strokeStyle = 'rgba(236,222,180,.75)';
      g.lineWidth = Math.max(1, 1.4 * dpr);
      if (g.roundRect) { g.beginPath(); g.roundRect(sqx, sqz, sqw, sqh, Math.max(2 * dpr, rr2)); g.stroke(); }
      else g.strokeRect(sqx, sqz, sqw, sqh);
    } catch (e) {}
  }


  // ليبل بخلفية شبه معتمة: مقروء فوق أي ماركر أو سهم، مش حروف مكسورة
  function drawLabelPill(txt, cx, cy, color) {
    const w = g.measureText(txt).width;
    const h = 13 * dpr;
    const px2 = 6 * dpr, py = 3 * dpr;
    g.save();
    g.fillStyle = 'rgba(0,0,0,.72)';
    const rx = cx - w / 2 - px2, ry = cy - h / 2 - py, rw = w + px2 * 2, rh = h + py * 2, rr = 5 * dpr;
    if (g.roundRect) { g.beginPath(); g.roundRect(rx, ry, rw, rh, rr); g.fill(); }
    else g.fillRect(rx, ry, rw, rh);
    g.restore();
    g.fillStyle = color;
    g.fillText(txt, cx, cy);
    return { x0: rx, x1: rx + rw, y0: ry, y1: ry + rh, w, h };
  }

  // أسماء الشوارع والميدان: بتترسم كل إطار مع حجز موقع السهم الحالي (كانت طبقة ثابتة والسهم بيتحرك)
  // b308: نقط الزباين بتترسم قبل أسماء الشوارع، فاسم الشارع كان بيقع فوق نقطة
  // وأول حرف مايتقراش. بنسجّل النقط وأسماء الشوارع بتتفادى مكانها.
  let lastPeopleDots = [];
  function drawNames() {
    if (!big) return;
    stationBox = stationLabelBox();
    const boxes = [];
    const pad = 4 * dpr;
    if (stationBox) boxes.push(stationBox);
    // كل شارات المحطات
    try {
      if (eco && eco.stations) {
        const rr = 9 * dpr + 4 * dpr;
        for (const st of eco.stations) {
          const bx = px(st.x), bz = pz(st.z);
          if (bx < -rr || bz < -rr || bx > W + rr || bz > H + rr) continue;
          boxes.push({ x0: bx - rr, x1: bx + rr, y0: bz - rr, y1: bz + rr });
        }
      }
    } catch (e) {}
    // زرار الإغلاق ✕
    try {
      const cr = closeX.getBoundingClientRect(), mr = cv.getBoundingClientRect();
      if (cr.width > 2) boxes.push({ x0: cr.left - mr.left - pad, x1: cr.right - mr.left + pad, y0: cr.top - mr.top - pad, y1: cr.bottom - mr.top + pad });
    } catch (e) {}
    // نقط الزباين المرسومة آخر فريم: الاسم بيتفاداها بدل ما يتكتب تحتها
    for (let i = 0; i < lastPeopleDots.length; i++) {
      const d = lastPeopleDots[i];
      boxes.push({ x0: d[0] - d[2] - pad, x1: d[0] + d[2] + pad, y0: d[1] - d[2] - pad, y1: d[1] + d[2] + pad });
    }
    const goal = (jobs && jobs.goal) ? jobs.goal() : null;
    const hitsAny = (cx, cy, w, h) => boxes.some((bb) => !(cx + w / 2 < bb.x0 || cx - w / 2 > bb.x1 || cy + h / 2 < bb.y0 || cy - h / 2 > bb.y1));

    /* b496 (المالك): أسماء الشوارع بقت مكتوبة على الشارع نفسه وماشية مع اتجاهه،
       مش صناديق معلّقة فوق الكتل. الشارع الطولاني اسمه بيلف ٩٠°، والعرضي أفقي،
       والاسم بيتقصّر لو الشارع الظاهر أقصر من النص. */
    /* b525: كان `streetOf` — دالة مش موجودة أصلًا، فكانت بترمي ReferenceError
       كل فريم والخريطة مفتوحة وفيه مشوار شغال (بلاغ مينا ٣:٠٢م). الصح `streetAt`. */
    let goalSt = null;
    try { goalSt = goal ? streetAt(goal.x, goal.z) : null; } catch (e) { goalSt = null; }
    const cands = [];
    for (const st3 of STREETS) {
      const full = streetLabel(st3);
      if (!full) continue;
      const p0 = st3.axis === 'z' ? pz(st3.from) : px(st3.from);
      const p1 = st3.axis === 'z' ? pz(st3.to) : px(st3.to);
      const lo = Math.max(0, Math.min(p0, p1));
      const hi = Math.min(st3.axis === 'z' ? H : W, Math.max(p0, p1));
      const len = hi - lo;
      if (len < 44 * dpr) continue;
      const cross = st3.axis === 'z' ? px(st3.c) : pz(st3.c);
      if (cross < -6 || cross > (st3.axis === 'z' ? W : H) + 6) continue;
      let score = st3.major ? 3 : 0;
      if (goalSt && st3.id === goalSt.id) score += 100;
      if (st3.id === 'ns0') score += 20;
      score += len / (600 * dpr);
      cands.push({ st3, full, lo, hi, mid: (lo + hi) / 2, cross, len, score });
    }
    cands.sort((x, y) => y.score - x.score);
    /* b496: الشوارع المتوازية قريبة من بعض، فلو كل اسم اتكتب في نفس الارتفاع
       الأسماء بتركب على بعض. بنجرّب ٥ مواضع على طول الشارع، وبنحجز صندوق كل اسم
       اتكتب، والاسم اللي مالوش مكان فاضي مايتكتبش — أنضف من حروف فوق حروف. */
    const nameBoxes = boxes.slice();
    try {
      if (SQUARE) nameBoxes.push({ x0: px(SQUARE.x0), x1: px(SQUARE.x1), y0: pz(SQUARE.z0), y1: pz(SQUARE.z1) });
      const tp = taxi.root.position;
      nameBoxes.push({ x0: px(tp.x) - 12 * dpr, x1: px(tp.x) + 12 * dpr, y0: pz(tp.z) - 12 * dpr, y1: pz(tp.z) + 12 * dpr });
    } catch (e) {}
    const usedCross = { z: [], x: [] };
    // أيقونات الأماكن بتحجز مكانها، فالاسم ميكتبش فوقها
    if (poi && poi.list) for (const q of poi.list) {
      if (hiddenTypes.has(q.type)) continue;
      const bx2 = px(q.x), bz2 = pz(q.z), rr2 = 11 * dpr;
      nameBoxes.push({ x0: bx2 - rr2, x1: bx2 + rr2, y0: bz2 - rr2, y1: bz2 + rr2 });
    }
    const fits = (cx, cy, w, h) => !nameBoxes.some((bb) => !(cx + w / 2 < bb.x0 || cx - w / 2 > bb.x1 || cy + h / 2 < bb.y0 || cy - h / 2 > bb.y1));
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 3 * dpr;
    g.strokeStyle = 'rgba(3,9,14,.92)';
    let placed = 0;
    for (const c2 of cands) {
      if (placed >= 12) break;
      g.font = '700 ' + Math.round((c2.st3.major ? 11 : 10) * dpr) + 'px Cairo,system-ui,Tahoma';
      let txt = c2.full;
      let tw = g.measureText(txt).width;
      if (tw > c2.len - 12 * dpr) {
        txt = txt.replace(/^شارع\s+/, '').replace(/\s+Street$/i, '').trim();
        tw = txt ? g.measureText(txt).width : 0;
        if (!txt || tw > c2.len - 12 * dpr) continue;
      }
      const bw = c2.st3.axis === 'z' ? 19 * dpr : tw + 6 * dpr;
      const bh = c2.st3.axis === 'z' ? tw + 6 * dpr : 19 * dpr;
      let ok = false, my = 0;
      if (usedCross[c2.st3.axis].some((v) => Math.abs(v - c2.cross) < 34 * dpr)) continue;
      for (const f of [0.5, 0.33, 0.67, 0.22, 0.78]) {
        const mid = c2.lo + (c2.hi - c2.lo) * f;
        if (mid - tw / 2 < 4 * dpr || mid + tw / 2 > (c2.st3.axis === 'z' ? H : W) - 4 * dpr) continue;
        let cx = c2.st3.axis === 'z' ? c2.cross : mid;
        let cy = c2.st3.axis === 'z' ? mid : c2.cross;
        /* b515 (صوفيا/المالك): اسم الشارع كان بيتقص عند حرف الخريطة من فوق — الهامش بقى ٢٠ بكسل
           على المحورين بدل ١٥ على المحور الأفقي بس. */
        if (c2.st3.axis === 'x') cy = Math.min(H - 20 * dpr, Math.max(20 * dpr, cy));
        else cx = Math.min(W - 20 * dpr, Math.max(20 * dpr, cx));
        if (!fits(cx, cy, bw, bh)) continue;
        ok = true; my = mid;
        usedCross[c2.st3.axis].push(c2.cross);
        nameBoxes.push({ x0: cx - bw / 2, x1: cx + bw / 2, y0: cy - bh / 2, y1: cy + bh / 2 });
        break;
      }
      if (!ok) continue;
      g.save();
      if (c2.st3.axis === 'z') { g.translate(c2.cross, my); g.rotate(-Math.PI / 2); }
      else g.translate(my, c2.cross);
      g.strokeText(txt, 0, 0);
      g.fillStyle = c2.st3.major ? 'rgba(246,251,255,.97)' : 'rgba(214,228,240,.92)';
      g.fillText(txt, 0, 0);
      g.restore();
      placed++;
    }
  }

  function drawDynamic() {
    const reserved=[];
    let activeRaceGate = null;
    /* b679 (المالك): وقت السباق الميني-ماب مكنش فيه مسار ولا بوابات — اللاعب مش عارف يروح فين
       غير سهم عايم فوق المباني. بنرسم خط الحلبة + نقط البوابات فوق خريطة الشوارع. */
    try {
      const rt = opts && opts.route ? opts.route() : null;
      if (rt && rt.pts && rt.pts.length > 2 && (rt.state === 'count' || rt.state === 'run')) {
        g.save();
        g.lineJoin = 'round'; g.lineCap = 'round';
        g.strokeStyle = 'rgba(6,12,20,.85)'; g.lineWidth = 5.5 * dpr;
        g.beginPath();
        for (let i = 0; i < rt.pts.length; i++) { const x = px(rt.pts[i].x), z = pz(rt.pts[i].z); if (i) g.lineTo(x, z); else g.moveTo(x, z); }
        g.closePath(); g.stroke();
        g.strokeStyle = 'rgba(126,224,255,.95)'; g.lineWidth = 3 * dpr;
        g.beginPath();
        for (let i = 0; i < rt.pts.length; i++) { const x = px(rt.pts[i].x), z = pz(rt.pts[i].z); if (i) g.lineTo(x, z); else g.moveTo(x, z); }
        g.closePath(); g.stroke();
        if (rt.gates) {
          for (let i = 0; i < rt.gates.length; i++) {
            if (i === rt.activeGate) continue;
            const q = rt.gates[i];
            g.fillStyle = '#ffd166'; g.strokeStyle = 'rgba(6,12,20,.9)'; g.lineWidth = 1.6 * dpr;
            g.beginPath(); g.arc(px(q.x), pz(q.z), 3.6 * dpr, 0, Math.PI * 2); g.fill(); g.stroke();
          }
          activeRaceGate = rt.gates[rt.activeGate];
        }
        g.restore();
      }
    } catch (e) {}
    // محطات البنزين: شارة «ب» حتى على الحافة، مش سهم زبون
    if (eco && eco.stations && eco.stations.length) {
      const p0 = taxi.root.position;
      let nearI = 0, nearD = Infinity;
      for (let i = 0; i < eco.stations.length; i++) {
        const d = Math.hypot(eco.stations[i].x - p0.x, eco.stations[i].z - p0.z);
        if (d < nearD) { nearD = d; nearI = i; }
      }
      for (let i = 0; i < eco.stations.length; i++) {
        const st = eco.stations[i];
        const x = px(st.x), z = pz(st.z);
        const m = 10 * dpr;
        const off = x < m || x > W - m || z < m || z > H - m;
        if(off&&i!==nearI)continue;
        const sx=Math.min(W-m,Math.max(m,x)), sz=Math.min(H-m,Math.max(m,z));
        // شارة مربعة خضرا فيها «ب» + ماسورة بنزين صغيرة
        const r = (big ? 9 : 6.5) * dpr;
        reserved.push([sx,sz,r+3*dpr]);
        g.fillStyle = '#39d98a';
        g.beginPath();
        /* b456: دايرة زي باقي الأيقونات — كانت مربّع بزوايا مدوّرة */
        g.arc(sx, sz, r, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#04140c';
        g.font = '900 ' + Math.round(r * 1.5) + 'px system-ui,Tahoma';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(tr('ب'), sx, sz + 0.5 * dpr);
        if (big && i === nearI) {
          g.font = '700 ' + Math.round(9.5 * dpr) + 'px system-ui,Tahoma';
          g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(4,11,17,.92)';
          // الليبل جنب الشارة على اليمين، مش فوقها — كان بيركب على شارته
          let lx = x + r + 6 * dpr, ly = z + 0.5 * dpr;
          try {
            const tw0 = g.measureText(tr('محطة بنزين')).width;
            if (lx + tw0 > W - 12 * dpr) lx = Math.max(12 * dpr, x - r - 6 * dpr - tw0);
            ly = Math.min(H - 26 * dpr, Math.max(16 * dpr, ly));
          } catch (e) {}
          g.textAlign = 'left';
          try {
            const tw = g.measureText(tr('محطة بنزين')).width;
            g.fillStyle = 'rgba(4,11,17,.85)';
            if (g.roundRect) { g.beginPath(); g.roundRect(lx - 3 * dpr, ly - 9 * dpr, tw + 6 * dpr, 16 * dpr, 4 * dpr); g.fill(); }
            else g.fillRect(lx - 3 * dpr, ly - 9 * dpr, tw + 6 * dpr, 16 * dpr);
          } catch (e) {}
          g.strokeText(tr('محطة بنزين'), lx, ly);
          g.fillStyle = 'rgba(57,217,138,.98)';
          g.fillText(tr('محطة بنزين'), lx, ly);
        }
      }
      // المسافة لأقرب محطة على الخريطة الكبيرة
      if (big && nearD < Infinity) {
        g.font = '700 ' + Math.round(12 * dpr) + 'px system-ui,Tahoma';
        g.fillStyle = 'rgba(57,217,138,.95)';
        g.textAlign = 'left'; g.textBaseline = 'top';
        // مسافة صريحة بين الكلمة والرقم والوحدة — كانت بتطلع «Nearest station99m»
        const lbl = (isEn() ? 'Nearest station ' : tr('أقرب محطة ')) + Math.round(nearD) + (isEn() ? ' m' : tr(' م'));
        const lw = g.measureText(lbl).width;
        g.fillStyle = 'rgba(4,11,17,.9)';
        if (g.roundRect) { g.beginPath(); g.roundRect(12 * dpr, H - 62 * dpr, lw + 12 * dpr, 19 * dpr, 5 * dpr); g.fill(); }
        else g.fillRect(12 * dpr, H - 62 * dpr, lw + 12 * dpr, 19 * dpr);
        g.fillStyle = 'rgba(57,217,138,.98)';
        g.fillText(lbl, 18 * dpr, H - 53 * dpr);
      }
    }

    // الهدف
    const goal = jobs && jobs.goal ? jobs.goal() : null;
    /* b1127 (الإدارة/مينا): خط المسار على الشوارع — اللاعب يشوف إن الطريق بيلف
       حوالين البلوك، مش خط مستقيم عبر المبنى. */
    if (goal && taxi) {
      try {
        const rt = roadRoute({ x: taxi.root.position.x, z: taxi.root.position.z }, goal);
        if (rt && rt.length > 1) {
          g.save();
          g.strokeStyle = 'rgba(255,200,0,.85)';
          g.lineWidth = Math.max(1.5, 2.2 * dpr);
          g.lineJoin = 'round'; g.lineCap = 'round';
          g.setLineDash([5 * dpr, 4 * dpr]);
          g.beginPath();
          for (let i = 0; i < rt.length; i++) {
            const sx = px(rt[i].x), sz = pz(rt[i].z);
            if (i === 0) g.moveTo(sx, sz); else g.lineTo(sx, sz);
          }
          g.stroke();
          g.setLineDash([]);
          g.restore();
        }
      } catch (e) {}
    }
    if (goal) {
      let x = px(goal.x), z = pz(goal.z);
      const m = 8 * dpr;
      if (x < m || x > W - m || z < m || z > H - m) {
        // برّه الكادر: نرسم سهم على الحرف في اتجاه الهدف
        const p0 = taxi.root.position;
        const ang = Math.atan2(goal.x - p0.x, -(goal.z - p0.z));
        const rx = W / 2 - m, rz = H / 2 - m;
        const ex = W / 2 + Math.sin(ang) * rx, ez = H / 2 - Math.cos(ang) * rz;
        g.save(); g.translate(ex, ez); g.rotate(ang);
        g.fillStyle = '#FFC800';
        g.beginPath(); g.moveTo(0, -6 * dpr); g.lineTo(5 * dpr, 4 * dpr); g.lineTo(-5 * dpr, 4 * dpr); g.closePath(); g.fill();
        g.restore();
        x = null;
      }
      if (x === null) { /* اتّرسم سهم الحرف */ } else {
      g.fillStyle = '#FFC800';
      g.beginPath();
      g.moveTo(x, z - 6 * dpr); g.lineTo(x + 5 * dpr, z); g.lineTo(x, z + 6 * dpr); g.lineTo(x - 5 * dpr, z);
      g.closePath(); g.fill();
      }
    }

    // العربية + اتجاهها
    const p = taxi.root.position;
    const q = taxi.root.rotationQuaternion;
    let yaw = taxi.root.rotation.y;
    if (q) yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z));
    const cx = px(p.x), cz = pz(p.z), s0 = (big ? 7 : 5) * dpr;
    g.save();
    g.translate(cx, cz);
    g.rotate(-yaw);
    g.fillStyle = '#ff5a3c';
    g.beginPath();
    g.moveTo(0, s0 * 1.2);
    g.lineTo(s0 * 0.8, -s0 * 0.9);
    g.lineTo(0, -s0 * 0.4);
    g.lineTo(-s0 * 0.8, -s0 * 0.9);
    g.closePath(); g.fill();
    g.restore();

    /* b454: علامة المحطة على الخريطة المصغرة — كانت بترسم على الخريطة الكبيرة بس.
       دايرة خضرا فيها «ب» أبيض. بتبان لما المحطة جوه مدى الخريطة (أو ٤٠٠ متر). */
    try {
      if (eco && eco.stations) {
        const R = big ? 5.6 * dpr : 4.6 * dpr;
        for (const st of eco.stations) {
          const d = Math.hypot(st.x - p.x, st.z - p.z);
          if (d > 400) continue;
          const x = px(st.x), y = pz(st.z);
          if (!(x > 4 && x < W - 4 && y > 4 && y < H - 4)) continue;
          g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2);
          g.fillStyle = '#1fbf6b'; g.fill();
          g.lineWidth = 1.6 * dpr; g.strokeStyle = '#06251a'; g.stroke();
          g.fillStyle = '#ffffff';
          g.font = '700 ' + Math.round(R * 1.35) + 'px Cairo,system-ui,Tahoma';
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText('ب', x, y + 0.5 * dpr);
        }
      }
    } catch (e) {}

    /* b496 (المالك): أيقونة صغيرة لكل مكان على الخريطة بلون فئته، والضغط عليها
       بيورّي اسمها ومسافتها. الفئات اللي اللاعب خفاها من الدليل مش بتترسم. */
    if (poi && poi.list && poi.list.length) {
      const p0 = taxi.root.position;
      for (const q of poi.list) {
        if (hiddenTypes.has(q.type)) continue;
        const x = px(q.x), y = pz(q.z);
        if (x < 7 * dpr || x > W - 7 * dpr || y < 7 * dpr || y > H - 7 * dpr) continue;
        const r = (big ? 8 : 5) * dpr;
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
        g.fillStyle = q.color; g.fill();
        g.lineWidth = 1.8 * dpr; g.strokeStyle = 'rgba(4,12,18,.92)'; g.stroke();
        if (big) {
          const t = poi.types[q.type];
          g.fillStyle = '#08131c';
          g.font = '900 ' + Math.round(r * 1.2) + 'px Tahoma,Arial';
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(t ? t.glyph : '•', x, y + 0.5 * dpr);
        }
        if (selPoi && selPoi.id === q.id) {
          g.beginPath(); g.arc(x, y, r + 4 * dpr, 0, Math.PI * 2);
          g.lineWidth = 2 * dpr; g.strokeStyle = '#ffffff'; g.stroke();
          const dist = Math.round(Math.hypot(q.x - p0.x, q.z - p0.z));
          const txt = (isEn() ? q.nameEn : q.name) + ' · ' + dist + (isEn() ? ' m' : ' م');
          g.font = '700 ' + Math.round(11 * dpr) + 'px Cairo,system-ui,Tahoma';
          g.textAlign = 'center'; g.textBaseline = 'middle';
          const tw = g.measureText(txt).width;
          let ly = y - r - 14 * dpr;
          if (ly < 18 * dpr) ly = y + r + 14 * dpr;
          ly = Math.min(H - 18 * dpr, Math.max(18 * dpr, ly));
          const lx = Math.min(W - tw / 2 - 12 * dpr, Math.max(tw / 2 + 12 * dpr, x));
          g.fillStyle = 'rgba(4,11,17,.92)';
          if (g.roundRect) { g.beginPath(); g.roundRect(lx - tw / 2 - 5 * dpr, ly - 9 * dpr, tw + 10 * dpr, 18 * dpr, 5 * dpr); g.fill(); }
          else g.fillRect(lx - tw / 2 - 5 * dpr, ly - 9 * dpr, tw + 10 * dpr, 18 * dpr);
          g.fillStyle = '#eaf6ff';
          g.fillText(txt, lx, ly);
        }
      }
    }

    // All six idle passengers have the same icon. Never promote one to a navigation arrow.
    lastPeopleDots = [];
    const people=jobs?.waiting?.()||[];
    const placedPeople=reserved.slice();
    for(const person of people){
      const m=(big?24:7)*dpr;
      const x=Math.min(W-m,Math.max(m,px(person.walk.x))), y=Math.min(H-m,Math.max(m,pz(person.walk.z)));
      // علامة الزبون: أكبر من نقطة، لون مختلف عن سهم اللاعب والهدف والمحطات،
      // ونبضة خفيفة بالحجم (حسابات بس، مفيش ميش جديد)
      const pulse=1+0.16*Math.sin(performance.now()/380 + (person.id||0));
      const r=(big?8:5.6)*dpr*pulse, gap=r*2+3*dpr;
      let xx=x, yy=y;
      if(placedPeople.some(a=>Math.hypot(a[0]-xx,a[1]-yy)<a[2]+r)){
        for(let k=1;k<=12;k++){
          const candidates=[[x+gap*k,y],[x-gap*k,y],[x,y+gap*k],[x,y-gap*k]];
          const good=candidates.find(a=>a[0]>=m&&a[0]<=W-m&&a[1]>=m&&a[1]<=H-m&&placedPeople.every(b=>Math.hypot(a[0]-b[0],a[1]-b[1])>=b[2]+r));
          if(good){[xx,yy]=good;break;}
        }
      }
      placedPeople.push([xx,yy,r+3*dpr]);
      lastPeopleDots.push([xx, yy, r]);
      g.fillStyle='#5ce1ff';g.strokeStyle='#08222c';g.lineWidth=2*dpr;
      g.beginPath();g.arc(xx,yy,r,0,Math.PI*2);g.fill();g.stroke();
      g.fillStyle='#ffffff';
      g.beginPath();g.arc(xx,yy,r*0.34,0,Math.PI*2);g.fill();
    }

    const marker = activeRaceGate;
    if (marker) {
      const pad = 8 * dpr, x = Math.max(pad, Math.min(W - pad, px(marker.x))), z = Math.max(pad, Math.min(H - pad, pz(marker.z)));
      g.fillStyle = '#51ffb1'; g.strokeStyle = '#071a16'; g.lineWidth = 2 * dpr;
      g.beginPath(); g.arc(x, z, 5.5 * dpr, 0, Math.PI * 2); g.fill(); g.stroke();
    }

    // الاسم الحالي في الوضع الكبير
    if (big) {
      const s = streetAt(p.x, p.z);
      g.fillStyle = 'rgba(6,14,20,.85)';
      g.fillRect(0, H - 20 * dpr, W, 20 * dpr);
      g.fillStyle = '#cfe6ff';
      g.font = '700 ' + Math.round((big ? 14 : 10) * dpr) + 'px system-ui,Tahoma';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(streetLabel(s), W / 2, H - 10 * dpr);
    }
  }

  function draw(force) {
    const now = performance.now();
    if (!force && now - lastDraw < 120) return;
    lastDraw = now;
    fit();
    if (!big) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, H);
      drawStatic(); drawDynamic();
      return;
    }
    if (stale) {
      stCv.width = W; stCv.height = H;
      withCtx(stx, () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); drawStatic(); });
      stale = false;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    g.drawImage(stCv, 0, 0);
    drawDynamic();
    drawNames();
  }

  // إرشاد ناحية الهدف: على طول / لف يمين / لف شمال + اسم الشارع
  function guidance() {
    const goal = jobs && jobs.goal ? jobs.goal() : null;
    if (!goal) return '';
    const p = taxi.root.position;
    const dx = goal.x - p.x, dz = goal.z - p.z;
    // «وصلت» لازم تطابق شرط إتمام المشوار بالظبط: 4.5 م + وقوف.
    // قبل كده كانت بتقول وصلت على 7 م واللاعب لسه لازم يزحف جوه الحلقة
    const dd = Math.hypot(dx, dz);
    /* b442: سطر الإرشاد كان عربي متجمّد (بيتحط textContent مباشرة، مش بيمر على المترجم) */
    const EN = isEn();
    if (dd < 4.5) return EN ? (Math.abs(taxi.speed) < 1.4 ? 'Arrived' : 'Stop here') : (Math.abs(taxi.speed) < 1.4 ? 'وصلت' : 'قف هنا');
    if (dd < 9) return EN ? 'Move closer to the ring' : 'قرّب جوّه الحلقة';
    /* b1127 (الإدارة/مينا): اللافتة كانت بتحسب اتجاه **مستقيم** للهدف، فبتقول
       «Straight · Mohamed Ali Street» والعربية باصّة على بلوك. بقت بتقرا من **نفس**
       مسار route.js اللى السهم والخريطة بيستخدموه — مصدر واحد: أول نقطة على المسار
       بعيدة ٨ م، واسم الشارع بتاعها هو الشارع اللى هتمشى فيه فعلًا. */
    const _rt = roadRoute({ x: p.x, z: p.z }, goal);
    const _wp = nextWaypoint(_rt, { x: p.x, z: p.z }, 8) || goal;
    const _dx = _wp.x - p.x, _dz = _wp.z - p.z;
    const q = taxi.root.rotationQuaternion;
    const yaw = q ? Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z)) : taxi.root.rotation.y;
    let diff = Math.atan2(_dx, _dz) - yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const st = streetAt(_wp.x, _wp.z);
    const nm = st ? ' · ' + streetLabel(st) : '';
    if (Math.abs(diff) < 0.3) return (EN ? 'Straight' : 'على طول') + nm;
    return (EN ? (diff > 0 ? 'Turn right' : 'Turn left') : (diff > 0 ? 'لف يمين' : 'لف شمال')) + nm;
  }

  function setZoom(z) {
    const nz = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
    if (Math.abs(nz - zoom) < 0.001) return;
    zoom = nz; stale = true; draw(true);
  }

  // تحريك وزوم بالماوس واللمس — على الخريطة الكبيرة بس عشان ما يتعارضش مع السواقة
  const pointers = new Map();
  let drag = null, pinch = null;
  cv.addEventListener('pointerdown', (e) => {
    if (!big) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, vx: viewX, vz: viewZ, t: performance.now(), moved: 0 };
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom };
      drag = null;
    }
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
  });
  cv.addEventListener('pointermove', (e) => {
    if (!big || !pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch.d > 0) setZoom(pinch.z * (d / pinch.d));
      return;
    }
    if (!drag) return;
    drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.x, e.clientY - drag.y));
    viewX = drag.vx - (e.clientX - drag.x) * dpr / sx;
    viewZ = drag.vz - (e.clientY - drag.y) * dpr / sz;
    stale = true; draw(true);
  });
  const endPointer = (e) => {
    // ضغطة سريعة من غير سحب = اختيار مكان على الخريطة
    if (drag && drag.moved < 7 && e.type === 'pointerup' && poi && poi.list) {
      const r = cv.getBoundingClientRect();
      const cx = (e.clientX - r.left) * dpr, cy = (e.clientY - r.top) * dpr;
      let best = null, bd = 20 * dpr;
      for (const q of poi.list) {
        if (hiddenTypes.has(q.type)) continue;
        const d = Math.hypot(px(q.x) - cx, pz(q.z) - cy);
        if (d < bd) { bd = d; best = q; }
      }
      selPoi = best;
      stale = true; draw(true);
    }
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!pointers.size) { drag = null; beginSettle(); }
  };
  cv.addEventListener('pointerup', endPointer);
  cv.addEventListener('pointercancel', endPointer);
  cv.addEventListener('wheel', (e) => {
    if (!big) return;
    e.preventDefault();
    setZoom(zoom * (e.deltaY > 0 ? 0.88 : 1.14));
  }, { passive: false });
  cv.addEventListener('dblclick', () => { if (!big) return; viewX = null; viewZ = null; zoom = 1; stale = true; draw(true); });

  addEventListener('resize', () => { resize(); draw(true); });
  resize();

  return {
    update: (dt) => draw(false),
    draw, toggle, guidance,
    // sx = بكسل الكانفس لكل متر عالم، dpr = بكسلات الكانفس لكل بكسل CSS.
    // 1:1 مع الماوس معناه إن حركة العرض بالعالم = حركة الماوس CSS × dpr / sx.
    view: () => ({ zoom, viewX, viewZ, min: ZOOM_MIN, max: ZOOM_MAX, sx, sz, dpr, W, H, big, settling: !!settle, inBounds: (() => { const b = mapBounds(sx); const t = clampView(b, false); return Math.abs(t.x - viewX) < 0.02 && Math.abs(t.z - viewZ) < 0.02; })() }),
    isBig: () => big,
    streets: () => STREETS,
    el: cv
  };
}
