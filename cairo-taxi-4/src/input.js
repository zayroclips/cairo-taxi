// لوحة المفاتيح + اللمس
export const input = {
  throttle: 0, brake: 0, steer: 0, handbrake: false, turbo: false,
  keys: Object.create(null),
  touch: { gas:0, brake:0, left:0, right:0, hand:0, turbo:0 },
  touchAt: { gas:0, brake:0, left:0, right:0, hand:0, turbo:0 }
};
const KEYMAP = {
  KeyW:'up', ArrowUp:'up', KeyS:'down', ArrowDown:'down',
  KeyA:'left', ArrowLeft:'left', KeyD:'right', ArrowRight:'right',
  Space:'hand', KeyC:'cam', KeyR:'reset', KeyQ:'quality', KeyH:'horn',
  ShiftLeft:'turbo', ShiftRight:'turbo', KeyT:'turbo',
  KeyM:'mute', KeyG:'map'
};
export function initInput(handlers = {}) {
  addEventListener('keydown', (e) => {
    const k = KEYMAP[e.code];
    if (!k) return;
    if (['up','down','left','right','hand'].includes(k)) e.preventDefault();
    if (!input.keys[k] && handlers.onKey) handlers.onKey(k);
    input.keys[k] = true;
  }, { passive:false });
  addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) input.keys[k] = false; });
  addEventListener('blur', () => { input.keys = Object.create(null); input.touch = { gas:0, brake:0, left:0, right:0, hand:0, turbo:0 }; });
  // اللمس المتعدد: لو الإصبع خرج من الشاشة أو التبويب اتغيّر، بنفك كل الأزرار
  addEventListener('pointercancel', () => { for (const k in input.touch) input.touch[k] = 0; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) for (const k in input.touch) input.touch[k] = 0; });

  // كل زرار بيقفل على إصبع واحد: لمسة تانية على نفس الزرار مش بتلخبطه،
  // والزرار بيتفك لو الإصبع اتحرك برّه أو اللمسة اتلغت (كان ممكن يفضل عالق).
  const bind = (id, prop) => {
    const el = document.getElementById(id);
    if (!el) return;
    let heldBy = null;
    const on = (e) => {
      e.preventDefault();
      if (heldBy !== null && heldBy !== e.pointerId) return;
      heldBy = e.pointerId;
      input.touch[prop] = 1; input.touchAt[prop] = performance.now();
      el.classList.add('on');
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
    };
    const off = (e) => {
      e.preventDefault();
      if (heldBy !== null && e.pointerId !== undefined && e.pointerId !== heldBy) return;
      heldBy = null;
      input.touch[prop] = 0; el.classList.remove('on');
    };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
    el.addEventListener('lostpointercapture', off);
  };
  bind('bg','gas'); bind('bb','brake'); bind('bl','left'); bind('br','right'); bind('bh','hand'); bind('bt','turbo');
}
export function readInput() {
  const k = input.keys, t = input.touch;
  input.throttle = (k.up ? 1 : 0) || t.gas;
  input.brake = (k.down ? 1 : 0) || t.brake;
  // بنزين وفرامل مع بعض (إبهامين على الشاشة) = اللي اتضغط آخر هو اللي يمشي.
  // قبل كده الاتنين كانوا بيوصلوا 1 وده كان بيلخبط الفرملة/الرجوع.
  if (input.throttle > 0 && input.brake > 0) {
    const at = input.touchAt;
    if ((at.brake || 0) >= (at.gas || 0)) input.throttle = 0; else input.brake = 0;
  }
  // يمين = إشارة موجبة: +X هو يمين العربية لما وشها +Z (نظام Babylon الأيسر)،
  // فموجب steer بيلف العجلات ناحية يمين الشاشة. كان معكوس قبل كده.
  input.steer = ((k.right ? 1 : 0) + t.right) - ((k.left ? 1 : 0) + t.left);
  input.steer = Math.max(-1, Math.min(1, input.steer));
  input.handbrake = !!(k.hand || t.hand);
  input.turbo = !!(k.turbo || t.turbo);
  return input;
}
