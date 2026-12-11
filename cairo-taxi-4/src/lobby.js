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
  function pick(mode) {
    close();
    if (opts.onMode) opts.onMode(mode);
  }
  // شاشة جوّه شاشة (الإعدادات/التحكم/عن اللعبة): نخفي اللوبي ونرجّعه أول ما الشاشة تقفل
  function openScreen(name) {
    if (!opts.onScreen) return;
    if (box) box.hidden = true;
    opts.onScreen(name);
    if (waitTimer) clearInterval(waitTimer);
    let t = 0;
    waitTimer = setInterval(() => {
      t++;
      const still = opts.screenOpen ? !!opts.screenOpen() : false;
      if (!still || t > 400) {
        clearInterval(waitTimer);
        waitTimer = 0;
        if (box && opened) box.hidden = false;
      }
    }, 150);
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
