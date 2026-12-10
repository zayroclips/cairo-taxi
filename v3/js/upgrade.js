/* Cairo Taxi 3.0 Premium Upgrade Layer
   Non-destructive add-on for Cairo Taxi 2.4.0.
   Loaded after the original modules; does not replace the game engine. */
(function (CT) {
  'use strict';
  if (!CT || !CT.CFG) return;

  // يقبل '#id' أو 'id' — النداءات في الملف بتستخدم '#'
  const $ = (sel) => document.getElementById(String(sel).replace(/^#/, ''));
  const STORE_KEY = 'cairo-taxi.v3.backup';
  let installPrompt = null;
  let panelOpen = false;
  let statsTimer = 0;

  const mobileDevice = () =>
    (matchMedia && matchMedia('(pointer:coarse)').matches) ||
    Math.min(innerWidth, innerHeight) < 560;

  // Hard cap: mobile devices stay at MEDIUM or lower, including auto-quality changes.
  const originalApplyQuality = CT.applyQuality;
  if (typeof originalApplyQuality === 'function') {
    CT.applyQuality = function () {
      const isMobile = mobileDevice();
      if (CT.save && CT.save.settings) {
        const maxQuality = isMobile ? 1 : 3;
        CT.save.settings.quality = Math.max(0, Math.min(maxQuality,
          Number(CT.save.settings.quality) || 0));
      }
      return originalApplyQuality.apply(this, arguments);
    };
  }

  // Keep runtime quality changes within the device's supported ceiling.
  const world = CT.world;
  if (world && typeof world.setQuality === 'function') {
    const originalSetQuality = world.setQuality.bind(world);
    world.setQuality = function (level) {
      const cap = (typeof CT.maxQ === 'function') ? CT.maxQ() : (mobileDevice() ? 1 : 3);
      return originalSetQuality(Math.max(0, Math.min(cap, Number(level) || 0)));
    };
  }

  function injectStyles() {
    if ($('#ct3-style')) return;
    const style = document.createElement('style');
    style.id = 'ct3-style';
    style.textContent = `
      #ct3-tools{position:fixed;z-index:55;left:50%;transform:translateX(-50%);bottom:max(12px,env(safe-area-inset-bottom));
        border:1px solid rgba(255,200,0,.45);border-radius:14px;background:rgba(5,18,24,.92);color:#ffd43b;
        padding:10px 14px;font:700 13px/1.2 system-ui,sans-serif;box-shadow:0 8px 26px #0008;cursor:pointer}
      #ct3-tools:focus-visible,#ct3-panel button:focus-visible,#ct3-panel select:focus-visible{outline:3px solid #fff;outline-offset:3px}
      #ct3-panel{position:fixed;z-index:56;inset:0;background:#02090dcc;display:none;align-items:center;justify-content:center;
        padding:16px;font-family:system-ui,sans-serif;color:#f5f7f8;direction:rtl}
      #ct3-panel.open{display:flex}
      #ct3-panel .ct3-card{width:min(560px,100%);max-height:min(86vh,760px);overflow:auto;background:linear-gradient(145deg,#102a33,#07151c);
        border:1px solid #ffffff26;border-radius:22px;padding:20px;box-shadow:0 24px 80px #000b}
      #ct3-panel h2{margin:0 0 4px;color:#ffd43b;font-size:23px}
      #ct3-panel .ct3-sub{color:#9db2ba;font-size:12px;margin-bottom:16px}
      #ct3-panel .ct3-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #ffffff18}
      #ct3-panel .ct3-row:last-child{border:0}
      #ct3-panel .ct3-note{color:#9fb3bd;font-size:12px;margin:-4px 0 6px;min-height:0}
      #ct3-panel .ct3-note:empty{display:none}
      #ct3-panel .ct3-row>label{white-space:nowrap;flex:0 0 auto}
      #ct3-panel .ct3-metric{text-align:left;direction:ltr}
      #ct3-panel label{font-size:14px;font-weight:650}
      #ct3-panel select,#ct3-panel button{font:inherit;border-radius:10px;padding:9px 12px;border:1px solid #ffffff30;background:#17323c;color:#fff}
      #ct3-panel button{cursor:pointer;font-weight:700}
      #ct3-panel button.primary{background:#ffc800;color:#111;border-color:#ffc800}
      #ct3-panel .ct3-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
      #ct3-panel .ct3-note{color:#9db2ba;font-size:12px;line-height:1.6;margin-top:12px}
      #ct3-panel .ct3-metric{font-variant-numeric:tabular-nums;color:#ffd43b;font-weight:800}
      @media(max-width:600px){#ct3-tools{padding:9px 11px}#ct3-panel .ct3-card{padding:16px}}
      @media(prefers-reduced-motion:reduce){#ct3-panel *,#ct3-tools{scroll-behavior:auto!important;animation:none!important;transition:none!important}}
    `;
    document.head.appendChild(style);
  }

  function getMetrics() {
    const r = world && world.renderer && world.renderer.info && world.renderer.info.render;
    return {
      calls: r ? r.calls : '—',
      triangles: r ? Number(r.triangles).toLocaleString('en-US') : '—',
      cars: CT.traffic && CT.traffic.count != null ? CT.traffic.count : '—',
      peds: CT.peds && CT.peds.count != null ? CT.peds.count : '—'
    };
  }

  function saveBackup() {
    const keys = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('cairo-taxi.')) keys.push(key);
      }
      const payload = {
        app: 'Cairo Taxi',
        format: 1,
        createdAt: new Date().toISOString(),
        entries: keys.map(key => [key, localStorage.getItem(key)])
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {type:'application/json'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'cairo-taxi-save-backup.json'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      localStorage.setItem(STORE_KEY, payload.createdAt);
      return true;
    } catch (e) {
      console.error('[Cairo Taxi 3.0] Backup failed', e);
      alert('تعذّر إنشاء النسخة الاحتياطية. تأكد من السماح بالتخزين في المتصفح.');
      return false;
    }
  }

  function restoreBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const payload = JSON.parse(String(reader.result || '{}'));
        if (payload.app !== 'Cairo Taxi' || !Array.isArray(payload.entries)) {
          throw new Error('Invalid backup format');
        }
        if (!confirm('سيتم استبدال بيانات الحفظ الحالية. هل تريد المتابعة؟')) return;
        payload.entries.forEach(([key, value]) => {
          if (typeof key === 'string' && key.startsWith('cairo-taxi.') &&
              (typeof value === 'string' || value === null)) {
            if (value === null) localStorage.removeItem(key);
            else localStorage.setItem(key, value);
          }
        });
        alert('تم استيراد الحفظ. سيتم إعادة تحميل اللعبة.');
        location.reload();
      } catch (e) {
        alert('ملف النسخة الاحتياطية غير صالح أو تالف.');
      }
    };
    reader.readAsText(file);
  }

  // الإعدادات بتعرض الجودة الفعلية اللي اللعبة شغالة بيها، والسقف بيتطبق على الاختيارات
  function syncQualityUI() {
    const sel = $('#ct3-quality');
    if (!sel) return;
    const max = (typeof CT.maxQ === 'function') ? CT.maxQ() : (mobileDevice() ? 1 : 3);
    for (const opt of sel.options) opt.disabled = Number(opt.value) > max;
    const level = (typeof CT.getAutoQ === 'function') ? CT.getAutoQ()
      : (CT.save && CT.save.settings ? CT.save.settings.quality : 0);
    const safe = Math.max(0, Math.min(max, Number(level) || 0));
    sel.value = String(safe);
    const note = $('#ct3-quality-note');
    if (note) note.textContent = max < 3 ? 'الموبايل مسموح له لحد ' + sel.options[safe].textContent + ' كحد أقصى' : '';
  }

  function setQuality(value) {
    const sv = CT.save;
    const cap = mobileDevice() ? 1 : 3;
    const q = Math.max(0, Math.min(cap, Number(value) || 0));
    if (sv && sv.settings) {
      sv.settings.quality = q;
      try { if (typeof sv.commit === 'function') sv.commit(); } catch (_) {}
    }
    try {
      if (typeof CT.applyQuality === 'function') CT.applyQuality();
      else if (world && world.setQuality) world.setQuality(q);
    } catch (e) { console.warn('[Cairo Taxi 3.0] Quality change failed', e); }
    updateMetrics();
  }

  function updateMetrics() {
    const m = getMetrics();
    const el = $('#ct3-metrics');
    if (el) el.textContent = `Draw calls: ${m.calls}  •  Triangles: ${m.triangles}  •  Cars: ${m.cars}  •  Pedestrians: ${m.peds}`;
  }

  function openPanel() {
    const panel = $('#ct3-panel');
    if (!panel) return;
    panel.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
    panelOpen = true;
    syncQualityUI();
    updateMetrics();
    clearInterval(statsTimer);
    statsTimer = setInterval(updateMetrics, 1000);
    const close = $('#ct3-close');
    if (close) close.focus();
  }

  function closePanel() {
    const panel = $('#ct3-panel');
    if (!panel) return;
    panel.classList.remove('open');
    panel.setAttribute('aria-hidden', 'true');
    panelOpen = false;
    clearInterval(statsTimer);
    const trigger = $('#ct3-tools');
    if (trigger) trigger.focus();
  }

  function mountTools() {
    injectStyles();
    if (!$('#ct3-tools')) {
      const trigger = document.createElement('button');
      trigger.id = 'ct3-tools';
      trigger.type = 'button';
      trigger.textContent = '⚙ أدوات ' + CT.CFG.version;
      trigger.setAttribute('aria-label', 'فتح أدوات Cairo Taxi ' + CT.CFG.version);
      trigger.addEventListener('click', openPanel);
      document.body.appendChild(trigger);
    }
    if (!$('#ct3-panel')) {
      const panel = document.createElement('div');
      panel.id = 'ct3-panel';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      panel.setAttribute('aria-hidden', 'true');
      panel.setAttribute('aria-labelledby', 'ct3-title');
      panel.innerHTML = `
        <div class="ct3-card">
          <h2 id="ct3-title">Cairo Taxi ${CT.CFG.version}</h2>
          <div class="ct3-sub">مركز الأدوات والأداء والنسخ الاحتياطي · بناء ${CT.CFG.build}</div>
          <div class="ct3-row"><label for="ct3-quality">جودة الرسومات</label>
            <select id="ct3-quality">
              <option value="0">منخفضة / LOW</option>
              <option value="1">متوسطة / MEDIUM</option>
              <option value="2">عالية / HIGH</option>
              <option value="3">خرافية / ULTRA</option>
            </select>
          </div>
          <div class="ct3-note" id="ct3-quality-note"></div>
          <div class="ct3-row"><label for="ct3-time">وقت اليوم</label>
            <select id="ct3-time"></select>
          </div>
          <div class="ct3-row"><label>حالة الأداء</label><span id="ct3-metrics" class="ct3-metric">—</span></div>
          <div class="ct3-actions">
            <button type="button" class="primary" id="ct3-export">تصدير الحفظ</button>
            <button type="button" id="ct3-import">استيراد الحفظ</button>
            <button type="button" id="ct3-fullscreen">ملء الشاشة</button>
            <button type="button" id="ct3-install" hidden>تثبيت اللعبة</button>
            <button type="button" id="ct3-credits">المصادر والتراخيص</button>
            <button type="button" id="ct3-close">إغلاق</button>
          </div>
          <input id="ct3-file" type="file" accept="application/json,.json" hidden>
          <div class="ct3-note">على الهواتف والأجهزة الضعيفة يتم تقييد الجودة تلقائيًا إلى MEDIUM كحد أقصى. تصدير الحفظ ينشئ نسخة احتياطية محلية لا تُرسل إلى أي خادم.</div>
        </div>`;
      panel.addEventListener('click', e => { if (e.target === panel) closePanel(); });
      document.body.appendChild(panel);

      const quality = $('#ct3-quality');
      if (quality) {
        const current = CT.save && CT.save.settings ? Number(CT.save.settings.quality) || 0 : 1;
        quality.addEventListener('change', () => setQuality(quality.value));
        syncQualityUI();
      }

      const time = $('#ct3-time');
      if (time && CT.CFG && Array.isArray(CT.CFG.tod)) {
        CT.CFG.tod.forEach((item, index) => {
          const option = document.createElement('option');
          option.value = String(index);
          option.textContent = item.n || `Time ${index + 1}`;
          time.appendChild(option);
        });
        const savedTime = CT.save && CT.save.settings ? Number(CT.save.settings.tod) || 0 : 0;
        time.value = String(savedTime);
        time.addEventListener('change', () => {
          const value = Number(time.value) || 0;
          if (CT.save && CT.save.settings) {
            CT.save.settings.tod = value;
            try { CT.save.commit(); } catch (_) {}
          }
          if (world && typeof world.setTod === 'function') world.setTod(value, true);
        });
      }

      $('#ct3-export').addEventListener('click', saveBackup);
      $('#ct3-import').addEventListener('click', () => $('#ct3-file').click());
      $('#ct3-file').addEventListener('change', e => restoreBackup(e.target.files && e.target.files[0]));
      $('#ct3-fullscreen').addEventListener('click', () => {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      });
      $('#ct3-credits').addEventListener('click', () => {
        window.open('ATTRIBUTION.txt', '_blank', 'noopener');
      });
      $('#ct3-close').addEventListener('click', closePanel);
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && panelOpen) { e.stopPropagation(); closePanel(); }
      }, true);
    }
  }

  function setupPWA() {
    if (window.__CT3_ALLOW_SW === true && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').then(reg => {
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (worker) worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              console.info('[Cairo Taxi 3.0] Update ready; reload to apply.');
            }
          });
        });
      }).catch(err => console.warn('[Cairo Taxi 3.0] Offline cache unavailable:', err));
    }
    addEventListener('beforeinstallprompt', event => {
      event.preventDefault();
      installPrompt = event;
      const btn = $('#ct3-install');
      if (btn) btn.hidden = false;
    });
    document.addEventListener('click', async event => {
      if (event.target && event.target.id === 'ct3-install' && installPrompt) {
        installPrompt.prompt();
        await installPrompt.userChoice;
        installPrompt = null;
        event.target.hidden = true;
      }
    });
  }

  // رقم البناء ظاهر في الركن عشان أي صورة من اللعبة توري أي نسخة شغالة
  function mountBuildTag() {
    if (document.getElementById('ct3-build')) return;
    const d = document.createElement('div');
    d.id = 'ct3-build';
    d.textContent = 'v' + CT.CFG.version + ' · ' + CT.CFG.build + (CT.CFG.deploy ? ' · ' + CT.CFG.deploy : '');
    // نسخة الكاش كمان، عشان الصورة تبيّن اللاعب على أي نسخة بالظبط
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.controller) {
        fetch('sw.js', { cache: 'no-store' }).then(r => r.text()).then(t => {
          const m = /CACHE_NAME\s*=\s*'([^']+)'/.exec(t);
          if (m) d.textContent += ' · ' + m[1].replace('cairo-taxi-', '');
        }).catch(() => {});
      }
    } catch (e) {}
    d.style.cssText = 'position:fixed;left:8px;bottom:6px;z-index:60;font:600 11px/1.4 system-ui,sans-serif;' +
      'color:rgba(255,255,255,.55);text-shadow:0 1px 2px rgba(0,0,0,.65);pointer-events:none;user-select:none;letter-spacing:.02em';
    document.body.appendChild(d);
  }

  function init() {
    if (CT.__cairoTaxi3Ready) return;
    CT.__cairoTaxi3Ready = true;
    mountTools();
    document.addEventListener('ct-quality', () => syncQualityUI());
    setupPWA();
    document.documentElement.dataset.cairoTaxiVersion = CT.CFG.version + '-' + CT.CFG.build;
    mountBuildTag();
    console.info('[Cairo Taxi 3.0] Premium upgrade layer initialized.');
  }

  // CT.boot is invoked by loader only after all modules have loaded.
  const originalBoot = CT.boot;
  if (typeof originalBoot === 'function') {
    CT.boot = async function () {
      await originalBoot.apply(this, arguments);
      init();
    };
  } else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, {once:true});
  } else {
    init();
  }
})(window.CT);
