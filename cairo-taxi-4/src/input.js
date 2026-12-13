// لوحة المفاتيح + اللمس
import { isEn } from './i18n.js';
// سقف سرعة الكروز للبنزين التلقائي: البنزين بيثبت عند ٦٥ كم/س ويسيب العربية
// تنزل لوحدها لو زادت. اللي عايز أسرع يدوس بنزين بنفسه (الدوسة اليدوية فوق السقف دايمًا)
export const autoGasState = { kmh: 0, cap: 65 };

export const input = {
  throttle: 0, brake: 0, steer: 0, handbrake: false, turbo: false,
  // بنزين تلقائي: العربية بتمشي لوحدها واللاعب بيوجّه بس — ده الوضع الافتراضي على الموبايل
  autoGas: true,
  // البنزين التلقائي مبيشتغلش غير بعد أول لمسة سواقة: قبل كده العربية واقفة،
  // عشان اللاعب ميشوفش عربية بتجري لوحدها بتروح تخبط وتـبعد عن الزبون
  armed: false,
  keys: Object.create(null),
  touch: { gas:0, brake:0, left:0, right:0, hand:0, turbo:0 },
  touchAt: { gas:0, brake:0, left:0, right:0, hand:0, turbo:0 }
};

// المفاتيح بتتقرا بالكود الفيزيائي (e.code) مش بالحرف: كيبورد عربي أو AZERTY
// بيدّي حرف تاني في e.key، بس KeyW بتفضل KeyW في كل اللغات.
// المصدر الوحيد للاختصارات: شاشة «التحكم» بتتبني من نفس الخريطة دي.
export const KEYMAP = {
  KeyW:'up', ArrowUp:'up', KeyS:'down', ArrowDown:'down',
  KeyA:'left', ArrowLeft:'left', KeyD:'right', ArrowRight:'right',
  Space:'hand', ShiftLeft:'turbo', ShiftRight:'turbo', KeyT:'turbo',
  KeyH:'horn', KeyC:'cam', KeyG:'map',
  KeyR:'radio', KeyN:'station', KeyM:'mute',
  KeyX:'reset', Escape:'pause'
};

// الترتيب هنا هو ترتيب العرض جوّه الشاشة (حروف الأول، بعدها مسافة/أسهم)
const KEY_LABEL = {
  KeyW:'W', ArrowUp:'↑', KeyS:'S', ArrowDown:'↓',
  KeyA:'A', KeyD:'D', ArrowLeft:'←', ArrowRight:'→',
  Space:'Space', ShiftLeft:'Shift', ShiftRight:'Shift', KeyT:'T',
  KeyH:'H', KeyC:'C', KeyG:'G', KeyR:'R', KeyN:'N', KeyM:'M', KeyX:'X', Escape:'Esc'
};

// أسماء المفاتيح اللي ليها اسم عربي متعارف عليه (الحروف W A S D بتفضل لاتيني)
const AR_KEY = { Space: 'مسافة', Shift: 'شيفت', Esc: 'خروج', Enter: 'إدخال' };

// ترتيب العرض في شاشة التحكم — الأفعال بس اللي مربوطة فعلًا بتظهر
const HELP = [
  ['بنزين', ['up']],
  ['فرامل ورجوع', ['down']],
  ['توجيه', ['left', 'right']],
  ['فرامل يد', ['hand']],
  ['تربو', ['turbo']],
  ['كلاكس', ['horn']],
  ['كاميرا', ['cam']],
  ['الخريطة', ['map']],
  ['راديو', ['radio']],
  ['محطة راديو تالية', ['station']],
  ['كتم الصوت', ['mute']],
  ['استعادة العربية', ['reset']],
  ['استراحة / إيقاف', ['pause']]
];

export function keyHelp() {
  const out = [];
  for (const [ar, acts] of HELP) {
    const ks = [];
    for (const code of Object.keys(KEY_LABEL)) {
      if (acts.indexOf(KEYMAP[code]) < 0) continue;
      let l = KEY_LABEL[code];
      if (isEn() === false) l = (AR_KEY[l] || l);   // مسافة/شيفت/خروج في الواجهة العربية
      if (ks.indexOf(l) < 0) ks.push(l);
    }
    if (ks.length) out.push({ ar, keys: ks.join(' / ') });
  }
  return out;
}

// المفاتيح اللي المتصفح بيستخدمها لوحده (تمرير الصفحة، تفعيل الزرار اللي عليه فوكس)
const SWALLOW = ['up', 'down', 'left', 'right', 'hand', 'turbo'];

// تلميح دواسة البنزين: بيظهر مرة واحدة في عمر اللاعب، وبيختفي أول ما يلمس أي زر سواقة
export function armGas() {
  if (input.armed) return;
  input.armed = true;
  try { localStorage.setItem('ct4.gasarmed', '1'); } catch (e) {}
  const h = document.getElementById('gashint');
  if (h) h.classList.remove('on');
  const b = document.getElementById('bg');
  if (b) b.classList.remove('nudge');
}
let hintPlaced = false;
// التلميح بيتحسب أول ما زرار الدواسة يبان (وقت اللعب مش والقائمة مفتوحة)
function ensureGasHint() {
  if (input.armed || hintPlaced) return;
  const b = document.getElementById('bg');
  if (!b || !b.getBoundingClientRect().width) return;
  const h = document.getElementById('gashint');
  if (h) h.textContent = isEn() ? 'Tap ▲' : 'دوس ▲';
  placeGasHint(); hintPlaced = true;
}
function placeGasHint() {
  const h = document.getElementById('gashint');
  const b = document.getElementById('bg');
  if (!h || !b) return;
  const r = b.getBoundingClientRect();
  if (!r.width) return;
  // العرض الفعلي للشيب ممكن يبقى ٨٨ أو أقل؛ بنوسطه على الدواسة وبعدين بنحشره
  // جوّه الشاشة (كان بيطلع ٧ بكسل بره الشاشة على ٣٩٠ لأن الوسطنة لوحدها مش كفاية)
  const w = h.offsetWidth || 88;
  const vw = (document.documentElement && document.documentElement.clientWidth) || innerWidth || 390;
  let left = Math.round(r.left + r.width / 2 - w / 2);
  left = Math.max(8, Math.min(left, Math.round(vw - 8 - w)));
  h.style.left = left + 'px';
  // كان لازق على زرار ▲ ومغطّيه — بنرفعه فوقه بمسافة واضحة
  h.style.top = Math.max(4, Math.round(r.top - 48)) + 'px';
}

export function initInput(handlers = {}) {
  addEventListener('keydown', (e) => {
    const k = KEYMAP[e.code];
    if (!k) return;
    // بنمنع المتصفح من تمرير الصفحة ومن تفعيل أي زرار واخد فوكس (Space على زرار = كليك)
    if (SWALLOW.indexOf(k) >= 0) { e.preventDefault(); armGas(); }
    // Esc لازم يشتغل مع كل دوسة: قبل كده لو الـkeyup ضاع (شاشة خدت الفوكس)
    // كان بيتقفل على أول دوسة وبعدها ميعملش حاجة
    // e.repeat مستثنى: دوسة Esc المتكررة كانت بتقفل وتفتح الوقفة ورا بعض
    if (!e.repeat && (k === 'pause' || !input.keys[k])) { if (handlers.onKey) handlers.onKey(k, e); }
    input.keys[k] = true;
  }, { passive: false });
  addEventListener('keyup', (e) => {
    const k = KEYMAP[e.code];
    if (!k) return;
    if (SWALLOW.indexOf(k) >= 0) e.preventDefault();
    input.keys[k] = false;
  }, { passive: false });
  addEventListener('blur', () => { input.keys = Object.create(null); input.touch = { gas:0, brake:0, left:0, right:0, hand:0, turbo:0 }; });
  // اللمس المتعدد: لو الإصبع خرج من الشاشة أو التبويب اتغيّر، بنفك كل الأزرار
  addEventListener('pointercancel', () => { for (const k in input.touch) input.touch[k] = 0; });
  // التاب اتقفل أو الصفحة اختفت: نفضّي الزراير عشان العربية متكملش ماشية لوحدها
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { input.keys = Object.create(null); input.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0, turbo: 0 }; }
  });

  // سحب على الكانفاس = توجيه (إصبع واحد، لمس بس). الأزرار شغالة زي ما هي وبتتجمع معاه.
  // الإزاحة الأفقية من نقطة اللمس: ٥٥ بكسل = توجيه كامل، ومنطقة ميتة ٦ بكسل، والتوجيه بيرجع صفر لما الإصبع يسيب.
  {
    const cv = document.getElementById('game');
    if (cv) {
      let did = null, x0 = 0;
      const DEAD = 6, FULL = 55;
      const setDrag = (x) => {
        let d = x - x0; const a = Math.abs(d);
        input.drag = a < DEAD ? 0 : Math.sign(d) * Math.min(1, (a - DEAD) / (FULL - DEAD));
      };
      cv.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' || did !== null) return;
        did = e.pointerId; x0 = e.clientX; input.drag = 0;
        try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      });
      cv.addEventListener('pointermove', (e) => { if (e.pointerId === did) setDrag(e.clientX); });
      const end = (e) => { if (e.pointerId === did) { did = null; input.drag = 0; } };
      cv.addEventListener('pointerup', end);
      cv.addEventListener('pointercancel', end);
      cv.addEventListener('lostpointercapture', end);
      addEventListener('blur', () => { did = null; input.drag = 0; });
    }
  }

  // كل زرار بيقفل على إصبع واحد: لمسة تانية على نفس الزرار مش بتلخبطه،
  // والزرار بيتفك لو الإصبع اتحرك برّه أو اللمسة اتلغت (كان ممكن يفضل عالق).
  // شبكة أمان: أي إصبع بيترفع في أي مكان على الشاشة بيفك كل زرار كان ماسكه —
  // كان الزرار بيفضل مضغوط للأبد لو الـpointerup وصل بـpointerId مختلف (بنزين عالق على تليفون حقيقي)
  const heldByPointer = new Map();
  const releasePointer = (pid) => {
    const fns = heldByPointer.get(pid);
    if (!fns) return;
    heldByPointer.delete(pid);
    for (const f of fns) { try { f(); } catch (e) {} }
  };
  const releaseAll = () => { for (const pid of Array.from(heldByPointer.keys())) releasePointer(pid); };
  document.addEventListener('pointerup', (e) => releasePointer(e.pointerId), true);
  document.addEventListener('pointercancel', (e) => releasePointer(e.pointerId), true);
  addEventListener('pointerup', (e) => releasePointer(e.pointerId), true);
  addEventListener('pointercancel', () => releaseAll(), true);
  addEventListener('blur', releaseAll);
  // تحرير كامل: مش بس الإصبع اللي اتلغى — بيمسح أي حالة ضغط عالقة (زرار فضل مضغوط
  // لأن الـpointerup ضاع تحت قايمة اتفتحت فوقه). بيتنادى كمان من main وقت فتح أي قايمة.
  const hardRelease = () => {
    try { releaseAll(); } catch (e) {}
    for (const k in input.touch) { input.touch[k] = 0; input.touchAt[k] = 0; }
    input.keys = Object.create(null);
    input.throttle = 0; input.brake = 0; input.steer = 0; input.handbrake = false; input.turbo = false;
    try { for (const el of document.querySelectorAll('.k.on')) el.classList.remove('on'); } catch (e) {}
  };
  globalThis.ct4ReleaseInputs = hardRelease;
  addEventListener('pagehide', hardRelease);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });

  const bind = (id, prop) => {
    const el = document.getElementById(id);
    if (!el) return;
    let heldBy = null;
    const on = (e) => {
      e.preventDefault();
      if (heldBy !== null && heldBy !== e.pointerId) return;
      heldBy = e.pointerId;
      armGas();
      input.touch[prop] = 1; input.touchAt[prop] = performance.now();
      el.classList.add('on');
      const rel = () => { if (heldBy === e.pointerId) heldBy = null; input.touch[prop] = 0; el.classList.remove('on'); };
      const arr = heldByPointer.get(e.pointerId) || [];
      arr.push(rel); heldByPointer.set(e.pointerId, arr);
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
    };
    const off = (e) => {
      e.preventDefault();
      heldBy = null;
      input.touch[prop] = 0; el.classList.remove('on');
      if (e.pointerId !== undefined) heldByPointer.delete(e.pointerId);
    };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
    el.addEventListener('lostpointercapture', off);
  };
  bind('bg','gas'); bind('bb','brake'); bind('bl','left'); bind('br','right'); bind('bh','hand'); bind('bt','turbo');

  // أول مرة في حياة اللاعب: التلميح على الدواسة. بعد كده مبيظهرش تاني
  let seen = false;
  try { seen = localStorage.getItem('ct4.gasarmed') === '1'; } catch (e) {}
  // «شاف التلميح قبل كده» مش معناه «العربية تتسلّح لوحدها»: التسليح من أزرار
  // السواقة في الجلسة دي بس، وإلا اللاعب الراجع يدخل المدينة والعربية تجري
  if (seen) { hintPlaced = true; input.armed = false; }
  else {
    const h = document.getElementById('gashint');
    const b = document.getElementById('bg');
    if (h) h.classList.add('on');
    if (b) b.classList.add('nudge');
    placeGasHint();
    addEventListener('resize', placeGasHint);
    setTimeout(placeGasHint, 400);
    setTimeout(placeGasHint, 1200);
  }
}
export function readInput() {
  ensureGasHint();
  const k = input.keys, t = input.touch;
  // autoGas بعد أول لمسة بس — قبل كده صفر، والعربية واقفة مستنية اللاعب.
  // والسقف: لو إحنا على ٦٥ كم/س أو أكتر البنزين التلقائي بيسيب الدواسة
  // أي فرامل أو فرامل يد بتلغي البنزين التلقائي فورًا — كانت الفرامل بتتغلب عليه
  // فالعربية تفضل ماشية ٦٧ ومبتقفش خالص
  // قرار جرجس: مفيش بنزين تلقائي خالص — العربية بتتحرك بس طول ما ▲ مضغوط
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
  input.steer = ((k.right ? 1 : 0) + t.right) - ((k.left ? 1 : 0) + t.left) + (input.drag || 0);
  input.steer = Math.max(-1, Math.min(1, input.steer));
  input.handbrake = !!(k.hand || t.hand);
  // فرامل قدم أو فرامل يد = البنزين صفر مهما كان مصدره (تلقائي أو يدوي)
  // Moving drift may use held manual throttle; taxi.js still cuts all power at standstill.
  if (input.brake > 0) input.throttle = 0;
  input.turbo = !!(k.turbo || t.turbo);
  return input;
}
