// خريطة مصغّرة: الشوارع والتقاطعات + العربية واتجاهها + الهدف + محطات البنزين
// بتتفتح كبيرة بـM أو بزرار على الشاشة. الرسم كله 2D على كانفس، بيتحدث 8 مرات في الثانية.
import { STREETS, AREA, SQUARE, streetAt } from './city.js';
import { t as tr, isEn } from './i18n.js';
const streetLabel = s => s ? (isEn() ? s.en : s.ar) : '';

export function createMinimap(opts) {
  const { taxi, jobs, eco } = opts;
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
    menuBtn.textContent = tr('القائمة الرئيسية');
    stale = true; draw(true);
  });
  const withCtx = (ctx, fn) => { const prev = g; g = ctx; try { fn(); } finally { g = prev; } };
  // view: مركز الكادر بالعالم + زوم (0.75× = الخريطة كلها)
  let zoom = 1, viewX = null, viewZ = null;
  const ZOOM_MIN = 0.75, ZOOM_MAX = 3;
  const MAP_TOP = 62;   // تحت سهم اتجاه الهدف اللي في الركن الشمال

  cv.id = 'ct4map';
  cv.style.cssText = 'position:fixed;left:10px;top:258px;z-index:22;border-radius:12px;box-sizing:border-box;' +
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
  menuBtn.textContent = tr('القائمة الرئيسية');
  menuBtn.style.cssText = 'position:fixed;z-index:24;display:none;height:46px;padding:0 20px;border-radius:23px;' +
    'background:rgba(20,26,34,.96);border:2px solid rgba(255,255,255,.55);color:#fff;font:700 14px Cairo,system-ui;' +
    'box-shadow:0 4px 14px rgba(0,0,0,.5);cursor:pointer;transform:translateX(-50%);left:50%';
  menuBtn.onclick = () => { toggle(false); try { if (opts.onMainMenu) opts.onMainMenu(); } catch (e) {} };
  document.body.appendChild(menuBtn);

  function sizeFor() {
    const vw = Math.min(window.innerWidth, window.innerHeight);
    /* b468 (المالك): ٩٢ بكسل كانت بتعرض المدينة كلها في ٩٢ بكسل — مستحيل تبان خريطة.
       ١٣٢ على الموبايل و١٥٦ على الديسكتوب، والـdpr لحد ٢٫٥ عشان الخطوط تفضل حادة. */
    const s = big ? Math.round(vw * 0.9) : (window.innerWidth < 520 ? 132 : 156);
    return s;
  }

  function resize() {
    stale = true;
    const s = sizeFor();
    dpr = Math.min(2.5, window.devicePixelRatio || 1);
    cv.width = Math.round(s * dpr); cv.height = Math.round(s * dpr);
    cv.style.width = s + 'px'; cv.style.height = s + 'px';
    if (big) {
      const vw = Math.min(window.innerWidth, window.innerHeight);
      const top = Math.max(8, Math.round((window.innerHeight - s) / 2));
      const left = Math.max(8, Math.round((window.innerWidth - s) / 2));
      cv.style.top = top + 'px';
      cv.style.left = left + 'px';
      cv.style.pointerEvents = 'auto';       // اللمس على اللوحة نفسها ميقفلش
      btn.textContent = tr('قفل الخريطة');
      back.style.display = 'block';
      closeX.style.display = 'block';
      closeX.style.top = (top + 8) + 'px';
      closeX.style.left = Math.min(window.innerWidth - 56, left + s - 54) + 'px';
      menuBtn.style.display = 'block';
      menuBtn.style.top = Math.min(window.innerHeight - 56, top + s + 12) + 'px';
    } else {
      cv.style.pointerEvents = 'none';
      back.style.display = 'none';
      closeX.style.display = 'none';
      menuBtn.style.display = 'none';
      cv.style.top = MAP_TOP + 'px';
      cv.style.left = '10px';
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
    // النيل غرب المدينة
    try {
      const nileX = px(-462);
      if (nileX > -W && nileX < W * 2) {
        const grad = g.createLinearGradient(nileX - 40 * dpr, 0, nileX + 12 * dpr, 0);
        grad.addColorStop(0, 'rgba(18,60,92,.95)');
        grad.addColorStop(1, 'rgba(24,86,124,.55)');
        g.fillStyle = grad;
        g.fillRect(Math.max(0, nileX - 120 * dpr), 0, Math.min(W, 132 * dpr), H);
      }
    } catch (e) {}
    /* b489 (المالك): الخريطة كانت مستطيلات رمادية وخطوط مستقيمة. بقت خريطة مدينة:
       كتل مباني بدرجات مختلفة، شوارع رئيسية أعرض وأفتح من الحواري، شريط أخضر
       الكورنيش على النيل، والميدان ساحة. */
    try {
      const xs = STREETS.filter((s) => s.axis === 'z').map((s) => s.c).sort((a, b) => a - b);
      const zs = STREETS.filter((s) => s.axis === 'x').map((s) => s.c).sort((a, b) => a - b);
      const SHADES = ['rgba(52,68,86,.92)', 'rgba(46,61,78,.92)', 'rgba(58,74,92,.92)', 'rgba(41,55,71,.92)'];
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
    // شريط أخضر الكورنيش بين النيل وأول شارع (نخل الكورنيش)
    try {
      const nileX = px(-462);
      if (nileX > -W && nileX < W * 2) {
        g.fillStyle = 'rgba(46,92,58,.85)';
        g.fillRect(Math.max(0, nileX + 6 * dpr), 0, Math.max(0, Math.min(W, 26 * dpr)), H);
      }
    } catch (e) {}
    // الشوارع: كسوة غامقة أوسع + تعبئة أفتح. الرئيسي أعرض وأفتح من الحارة.
    for (const s of STREETS) {
      const base = Math.max(2 * dpr, s.w * sx);
      const w = s.major ? base : base * 0.72;
      g.fillStyle = 'rgba(20,30,40,.95)';
      if (s.axis === 'z') g.fillRect(px(s.c) - w / 2 - dpr, pz(s.from), w + 2 * dpr, (s.to - s.from) * sz);
      else g.fillRect(px(s.from), pz(s.c) - w / 2 - dpr, (s.to - s.from) * sx, w + 2 * dpr);
    }
    for (const s of STREETS) {
      const base = Math.max(2 * dpr, s.w * sx);
      const w = s.major ? base : base * 0.72;
      g.fillStyle = s.major ? 'rgba(206,226,242,.92)' : 'rgba(150,175,197,.85)';
      if (s.axis === 'z') g.fillRect(px(s.c) - w / 2, pz(s.from), w, (s.to - s.from) * sz);
      else g.fillRect(px(s.from), pz(s.c) - w / 2, (s.to - s.from) * sx, w);
    }
    // خط منتصف باهت على الشوارع الرئيسية (زي خريطة مدن حقيقية)
    if (big) {
      g.fillStyle = 'rgba(60,80,100,.55)';
      for (const s of STREETS) {
        if (!s.major) continue;
        const w = Math.max(1, 1.1 * dpr);
        if (s.axis === 'z') g.fillRect(px(s.c) - w / 2, pz(s.from), w, (s.to - s.from) * sz);
        else g.fillRect(px(s.from), pz(s.c) - w / 2, (s.to - s.from) * sx, w);
      }
    }
    // ميدان التحرير: ساحة فاتحة بحلقة خضرا في النص
    try {
      const sqx = px(SQUARE.x0), sqz = pz(SQUARE.z0);
      const sqw = (SQUARE.x1 - SQUARE.x0) * sx, sqh = (SQUARE.z1 - SQUARE.z0) * sz;
      g.fillStyle = 'rgba(96,104,86,.9)';
      g.fillRect(sqx, sqz, sqw, sqh);
      g.fillStyle = 'rgba(74,120,74,.95)';
      const rr = Math.min(sqw, sqh) * 0.34;
      g.beginPath();
      g.arc(sqx + sqw / 2, sqz + sqh / 2, Math.max(2 * dpr, rr), 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(150,180,205,.45)';
      g.lineWidth = Math.max(1, 1.2 * dpr);
      g.strokeRect(sqx, sqz, sqw, sqh);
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

    // اسم الميدان
    try {
      if (SQUARE) {
        const sqx2 = px(SQUARE.x0), sqz2 = pz(SQUARE.z0);
        const sqw2 = (SQUARE.x1 - SQUARE.x0) * sx, sqh2 = (SQUARE.z1 - SQUARE.z0) * sz;
        const sqTxt = isEn() ? 'Tahrir Square' : 'ميدان التحرير';
        g.font = '700 ' + Math.round(11 * dpr) + 'px system-ui,Tahoma';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(4,11,17,.92)';
        const cx2 = sqx2 + sqw2 / 2, cy2 = sqz2 + sqh2 / 2;
        const w2 = g.measureText(sqTxt).width;
        const inside = cx2 - w2 / 2 > 4 * dpr && cx2 + w2 / 2 < W - 4 * dpr && cy2 > 12 * dpr && cy2 < H - 12 * dpr;
        // b313: الاسم كان بيختفي خالص لو نقطة زبون واقعة عليه — يعني اسم الهدف
        // بيغيب بالظبط لما اللاعب محتاجه. بنجرّبه في مكانه، وبعدين نزيحه خلية أو
        // اتنين (فوق/تحت/يمين/شمال) ونرسمه أول مكان فاضي. يختفي بس لو مفيش مكان.
        if (inside) {
          const tries = [[0, 0], [0, -15], [0, 15], [-20, 0], [20, 0], [-20, -15], [20, -15],
            [-20, 15], [20, 15], [0, -30], [0, 30], [-38, 0], [38, 0], [-38, -15], [38, -15]];
          for (let ti = 0; ti < tries.length; ti++) {
            const tx2 = cx2 + tries[ti][0] * dpr, ty2 = cy2 + tries[ti][1] * dpr;
            if (tx2 - w2 / 2 < 4 * dpr || tx2 + w2 / 2 > W - 4 * dpr || ty2 < 12 * dpr || ty2 > H - 12 * dpr) continue;
            if (hitsAny(tx2, ty2, w2 + 16 * dpr, 22 * dpr)) continue;
            drawLabelPill(sqTxt, tx2, ty2, 'rgba(210,228,242,.92)');
            break;
          }
        }
      }
    } catch (e) {}

    // أسماء الشوارع
    let stationPt = null;
    try {
      if (eco && eco.stations && eco.stations.length) {
        const p0 = taxi.root.position;
        let nd = Infinity;
        for (const st of eco.stations) { const dd = Math.hypot(st.x - p0.x, st.z - p0.z); if (dd < nd) { nd = dd; stationPt = st; } }
      }
    } catch (e) {}
    const streetOf = (pt) => {
      if (!pt) return null;
      let best = null, bd = Infinity;
      for (const st2 of STREETS) {
        const dd = st2.axis === 'z' ? Math.abs(pt.x - st2.c) : Math.abs(pt.z - st2.c);
        if (dd < bd) { bd = dd; best = st2; }
      }
      return bd <= 45 ? best : null;
    };
    const goalSt = streetOf(goal), stSt = streetOf(stationPt);
    const narrow = (cv.clientWidth || W / dpr) < 520;
    const maxN = narrow ? 4 : 8;
    const cands = [];
    for (const st3 of STREETS) {
      const full = streetLabel(st3);
      if (!full) continue;
      const short = full.replace(/^شارع\s+/, '').replace(/\s+Street$/i, '').trim() || full;
      let cx, cy;
      if (st3.axis === 'z') { cx = px(st3.c); cy = pz(st3.from + (st3.to - st3.from) * 0.3); }
      else { cx = px(st3.from + (st3.to - st3.from) * 0.72); cy = pz(st3.c) - 9 * dpr; }
      let score = st3.major ? 2 : 0;
      if (goalSt && st3.id === goalSt.id) score += 100;
      if (stSt && st3.id === stSt.id) score += 50;
      score += Math.abs(st3.to - st3.from) / 1000;
      cands.push({ full, short, cx, cy, score });
    }
    cands.sort((x, y) => y.score - x.score);
    g.font = '700 ' + Math.round(12 * dpr) + 'px system-ui,Tahoma';
    g.fillStyle = 'rgba(215,232,245,.92)';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 3.4 * dpr;
    g.strokeStyle = 'rgba(4,11,17,.92)';
    const lh = 13 * dpr;
    let placed = 0;
    for (const c2 of cands) {
      if (placed >= maxN) break;
      for (const txt of [c2.full, c2.short]) {
        const w = g.measureText(txt).width;
        if (w > W - 28 * dpr) continue;
        const cx = Math.min(Math.max(c2.cx, w / 2 + 22 * dpr), W - w / 2 - 22 * dpr);
        const cy = Math.min(Math.max(c2.cy, lh + 6 * dpr), H - lh - 6 * dpr);
        if (hitsAny(cx, cy, w + 24 * dpr, lh + 8 * dpr)) continue;
        // لو الليبل لازق في العربية، نزحزحه فوق أو تحت بدل ما يتراكب
        let ly2 = cy;
        try {
          const tp = taxi.root.position, tx2 = px(tp.x), tz2 = pz(tp.z);
          if (Math.abs(tx2 - cx) < w / 2 + 16 * dpr && Math.abs(tz2 - cy) < 22 * dpr) ly2 = (cy + 20 * dpr < H - lh) ? cy + 20 * dpr : cy - 20 * dpr;
        } catch (e) {}
        const box = drawLabelPill(txt, cx, ly2, 'rgba(232,242,250,.96)');
        boxes.push({ x0: box.x0 - 6 * dpr, x1: box.x1 + 6 * dpr, y0: box.y0 - 3 * dpr, y1: box.y1 + 3 * dpr });
        placed++;
        break;
      }
    }
  }

  function drawDynamic() {
    const reserved=[];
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
          const lx = x + r + 6 * dpr, ly = z + 0.5 * dpr;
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
        g.fillText((isEn() ? 'Nearest station ' : tr('أقرب محطة ')) + Math.round(nearD) + (isEn() ? ' m' : tr(' م')), 8 * dpr, 8 * dpr);
      }
    }

    // الهدف
    const goal = jobs && jobs.goal ? jobs.goal() : null;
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
    const q = taxi.root.rotationQuaternion;
    const yaw = q ? Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z)) : taxi.root.rotation.y;
    let diff = Math.atan2(dx, dz) - yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const st = streetAt(goal.x, goal.z);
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
    if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, vx: viewX, vz: viewZ };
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
    viewX = drag.vx - (e.clientX - drag.x) * dpr / sx;
    viewZ = drag.vz - (e.clientY - drag.y) * dpr / sz;
    stale = true; draw(true);
  });
  const endPointer = (e) => {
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
