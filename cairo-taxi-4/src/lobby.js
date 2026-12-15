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
  function pick(mode) {
    const now = Date.now();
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
