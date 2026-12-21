// اللوبي الخارجي: شاشة البداية قبل اللعب + الرجوع ليها من جوه اللعب
// كل الأوضاع هنا بتنده على حاجات موجودة أصلًا في اللعبة (مشوار/سباق/تحديات/جراج/قصة)
// فمفيش أي منطق لعب جديد في الملف ده — واجهة بس.
export function createLobby(opts = {}) {
  const box = document.getElementById('lobby');
  let opened = false;
  let waitTimer = 0;

  function open() {
    if (!box) return;
    box.hidden = false;
    opened = true;
  }
  function close() {
    if (!box) return;
    box.hidden = true;
    opened = false;
    if (waitTimer) { clearInterval(waitTimer); waitTimer = 0; }
  }
  let lastPick = 0;
  /* b1115 (الإدارة/مينا): حارس الـ٤٠٠ مللى مش كفاية لمشهد بياخد ٥ ثوانى يحمّل.
     اللاعب على موبايل بطيء بيدوس «ادخل المدينة» ٣ مرات وهو مستنى — وده اللى عمل
     الحالة السودة عند مينا (٣ نسخ شغالة فوق بعض). الحارس بقى **مرتبط بالتحميل**:
     الزرار بيتعطّل أول دوسة، وبيرجع بس لما `__ct4CityAssets.done` يبقى true
     (أو بعد سقف ٢٠ ثانية لو التحميل فشل). */
  let entering = false, enterPoll = 0;
  function setModeBtns(on) {
    try {
      if (!box) return;
      for (const b of box.querySelectorAll('button[data-mode]')) {
        b.disabled = !on;
        b.style.pointerEvents = on ? '' : 'none';
        b.style.opacity = on ? '' : '0.55';
      }
    } catch (e) {}
  }
  function pick(mode) {
    const now = Date.now();
    if (mode === 'play') {
      if (entering) return;
      entering = true;
      setModeBtns(false);
      const t0 = now;
      if (enterPoll) clearInterval(enterPoll);
      enterPoll = setInterval(() => {
        const ca = (typeof window !== 'undefined') ? window.__ct4CityAssets : null;
        if ((ca && ca.done) || Date.now() - t0 > 20000) {
          clearInterval(enterPoll); enterPoll = 0;
          entering = false; setModeBtns(true);
        }
      }, 250);
      close();
      if (opts.onMode) opts.onMode(mode);
      return;
    }
    if (now - lastPick < 400) return;   /* b455: ضغطتين سريعتين مايشغّلوش الوضع مرتين */
    lastPick = now;
    close();
    if (opts.onMode) opts.onMode(mode);
  }
  // شاشة جوّه شاشة (الإعدادات/التحكم/عن اللعبة): نخفي اللوبي ونرجّعه أول ما الشاشة تقفل
  function openScreen(name) {
    if (!opts.onScreen) return;
    if (box) box.hidden = true;
    opts.onScreen(name);
    if (waitTimer) { try { clearInterval(waitTimer); } catch (e) {} try { waitTimer.disconnect && waitTimer.disconnect(); } catch (e) {} waitTimer = 0; }
    /* b455: مراقبة #screen بدل polling كل ١٥٠ms — اللوبي يرجع في نفس الفريم */
    const scr = document.getElementById('screen');
    const back = () => { if (box && opened) box.hidden = false; };
    const stillOpen = () => (opts.screenOpen ? !!opts.screenOpen() : false);
    if (scr && typeof MutationObserver !== 'undefined') {
      const obs = new MutationObserver(() => {
        if (!stillOpen()) { obs.disconnect(); waitTimer = 0; back(); }
      });
      obs.observe(scr, { attributes: true, attributeFilter: ['hidden'] });
      waitTimer = obs;
      setTimeout(() => {   /* حماية ٤٠٠ms لو الشاشة ما اتقفلتش */
        if (waitTimer === obs && !stillOpen()) { obs.disconnect(); waitTimer = 0; back(); }
      }, 400);
    } else {
      let t = 0;
      waitTimer = setInterval(() => {
        t++;
        if (!stillOpen() || t > 400) { clearInterval(waitTimer); waitTimer = 0; back(); }
      }, 150);
    }
  }

  if (box) {
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.mode) { pick(b.dataset.mode); return; }
      if (b.dataset.l) { openScreen(b.dataset.l); return; }
    });
  }

  return { open, close, isOpen: () => opened, pick };
}
