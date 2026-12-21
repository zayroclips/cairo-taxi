// لوحة المفاتيح + اللمس
import { isEn } from './i18n.js';
// سقف سرعة الكروز للبنزين التلقائي: البنزين بيثبت عند ٦٥ كم/س ويسيب العربية
// تنزل لوحدها لو زادت. اللي عايز أسرع يدوس بنزين بنفسه (الدوسة اليدوية فوق السقف دايمًا)
export const autoGasState = { kmh: 0, cap: 45 };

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
  ['المحطة التالية', ['station']],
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
  // b308: كان بيلزق في حرف زرار ▲ — بنرفعه أعلى شوية
  /* b570 (المالك): التلميح كان بينزل 60 بكسل فوق زرار ▲ وبيقع على شريط «٦ ركاب قريبين»
     (التلميح 594–622 والشريط 579–623 على 390×844). الشريط بيظهر بعد كده فمينفعش نقيسه
     وقت التلميح، فبنحجز له باند ثابت في الرأسي: 75 بكسل فوق الباد + ارتفاع الشريط.
     في الأفقي الشريط فوق خلاص، فالتلميح بيفضل 60 بكسل فوق الزرار زي ما هو. */
  const hh = h.offsetHeight || 28;
  let top = Math.round(r.top - 60);
  if ((innerHeight || 0) > (innerWidth || 0)) top = Math.min(top, Math.round(r.top - 75 - hh - 8));
  top = Math.max(4, top);
  h.style.top = top + 'px';
}

/* b306: طريقة التحكم — إيماءات (الافتراضي، إيد واحدة) أو أزرار.
   في وضع الإيماءات الأزرار بتختفي من الشاشة (الكود زي ما هو) والمنطقة السفلية للسواقة. */
const CTL_KEY = 'ct4.controls';
/* b562 (مينا/المالك): الافتراضي كان «إيماءات» فكل أزرار السواقة السبعة كانت مخفية
   (body.gestures .pad{display:none}) والحاوية #controls ارتفاعها 0 — يعني مفيش بنزين
   على الموبايل خالص، وكارت الشرح بيوعد بأزرار. الافتراضي بقى «أزرار»، والإيماءات
   لسه شغالة في نفس الوقت لأنها على الكانفس مش على البادات. */
export function getControlsScheme() { return input.controls || 'buttons'; }
export function setControlsScheme(v) {
  input.controls = v === 'buttons' ? 'buttons' : 'gestures';
  try { localStorage.setItem(CTL_KEY, input.controls); } catch (e) {}
  applyControlsScheme();
  return input.controls;
}
function applyControlsScheme() {
  try { document.body.classList.toggle('gestures', getControlsScheme() === 'gestures'); } catch (e) {}
}

export function initInput(handlers = {}) {
  // b306: خيار «إيد شمال» — بيعكس منطقة السواقة بس، مش باقي الواجهة
  try {
    const qs = new URLSearchParams(location.search).get('ct4left');
    if (qs === '1') input.lefthand = true;
    else if (qs === '0') input.lefthand = false;
    else input.lefthand = localStorage.getItem('ct4.lefthand') === '1';
    const cs = new URLSearchParams(location.search).get('ct4controls');
    input.controls = cs === 'buttons' ? 'buttons' : cs === 'gestures' ? 'gestures' : (localStorage.getItem(CTL_KEY) === 'gestures' ? 'gestures' : 'buttons');
    applyControlsScheme();
  } catch (e) { input.controls = 'buttons'; }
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

  /* ---------- b306: طبقة إيماءات إيد واحدة ----------
     منطقة سواقة تحت (رأسي: y ≥ ٥٥٪ من الشاشة · أفقي: x ≥ 506 و y ≥ 130)، مفيش بدء لمسة
     في آخر ٢٤px من الجنبين ولا ٣٢px من تحت (إيماءة رجوع أندرويد).
     الإبهام على الشاشة = بنزين · سحب أفقي = دريكسيون (dead zone ٨px، مدى ٧٢px، منحنى x^1.5،
     والمركز بيتسحب ورا الإبهام) · سحب لتحت ٢٤→٦٤px = فرامل · سحب لفوق > ٥٦px = تربو ·
     خبطة لتحت ٤٨px في < ١٢٠ms = فرامل يد · tap < ١٨٠ms وحركة < ١٠px = كلاكس. */
  {
    const cv = document.getElementById('game');
    if (cv) {
      const DEAD = 8, FULL = 72, BRAKE0 = 24, BRAKE1 = 64, TURBO_Y = 56, HAND_FLICK = 48, TAP_MS = 180, TAP_PX = 10;
      let pid = null, x0 = 0, y0 = 0, cx = 0, t0 = 0, maxMove = 0, lastY = 0, lastT = 0, flickT = 0, handT = 0;
      const reset = () => { pid = null; input.drag = 0; input.gas = 0; input.gbrake = 0; input.gturbo = 0; input.ghand = 0; };
      const inZone = (x, y) => {
        const w = innerWidth, h = innerHeight;
        if (x < 24 || x > w - 24 || y > h - 32) return false;          // حواف النظام
        if (h > w) return y >= h * 0.55;                                // رأسي = النص التحتاني
        return input.lefthand ? (x <= w - 506 && y >= 130) : (x >= 506 && y >= 130);   // أفقي = يمين/شمال
      };
      cv.addEventListener('pointerdown', (e) => {
        /* b879 (مينا): الطبقة كانت **بتتجاهل الماوس** عمدًا — فالهارنس (maxTouchPoints=0)
           مش قادر يلف خالص. بقت بتقبل الماوس زي اللمس (الفأرة على الديسكتوب = نفس الإيماءة). */
        if (pid !== null) return;          // صباع تاني وقت السواقة = يتجاهل
        // b562: الإيماءات شغالة في الوضعين — البادات بتاخد لمسها لنفسها والكانفس بيسوق بالسحب
        if (!inZone(e.clientX, e.clientY)) return;
        pid = e.pointerId; x0 = cx = e.clientX; y0 = e.clientY; t0 = performance.now(); maxMove = 0;
        lastY = e.clientY; lastT = t0; flickT = 0;
        input.drag = 0; input.gas = 1; input.gbrake = 0; input.gturbo = 0; input.ghand = 0;
        try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      });
      cv.addEventListener('pointermove', (e) => {
        if (e.pointerId !== pid) return;
        const now = performance.now();
        const dy = e.clientY - y0;
        maxMove = Math.max(maxMove, Math.hypot(e.clientX - x0, e.clientY - y0));
        // المركز بيتسحب ورا الإبهام لو عدّى المدى — الرجوع للعكس فوري
        let dx = e.clientX - cx;
        if (dx > FULL) { cx += dx - FULL; dx = FULL; }
        else if (dx < -FULL) { cx += dx + FULL; dx = -FULL; }
        const edge = Math.min(e.clientX, innerWidth - e.clientX) - 24;
        const range = Math.max(40, Math.min(FULL, edge));               // قرب الحافة = مدى أقل
        const a = Math.abs(dx);
        input.drag = a <= DEAD ? 0 : Math.sign(dx) * Math.pow(Math.min(1, (a - DEAD) / Math.max(1, range - DEAD)), 1.5);
        input.gbrake = dy <= BRAKE0 ? 0 : Math.min(1, (dy - BRAKE0) / (BRAKE1 - BRAKE0));
        const up = -dy;
        if (up > TURBO_Y && up > 1.5 * Math.abs(dx)) input.gturbo = 1;
        else if (up < 40) input.gturbo = 0;
        // خبطة لتحت = ٤٨px لتحت في أقل من ١٢٠ms من بداية اللمسة
        if (dy >= HAND_FLICK && (now - t0) <= 120) {
          input.ghand = 1;
          /* b770 (مينا): خبطة الفرامل اليد كانت بتفضل عالقة لو الـpointerup ضاع
             (الإصبع اترفع بره الكانفس أو على زرار بياخد الـcapture). مهلة قصيرة
             بتفكّها لوحدها — الفرامل اليد مش حاجة تتساب مضغوطة. */
          clearTimeout(handT);
          handT = setTimeout(() => { input.ghand = 0; }, 260);
        }
        lastY = e.clientY; lastT = now;
      });
      const end = (e) => {
        // اللمسة الواحدة هي المسموحة في السواقة، فبنقبل رفع المؤشر الأساسي حتى لو
        // الـpointerId اتغيّر بين الضغط والرفع (بيحصل في تاتش أندرويد وفي وضع المحاكاة)
        if (pid === null) return;
        if (e && e.pointerId !== pid && e.isPrimary === false) return;
        const dur = performance.now() - t0;
        // كلاكس: tap قصير من غير حركة — بنستخدم نفس مسار زرار الكلاكس
        if (dur < TAP_MS && maxMove < TAP_PX) { try { const h = document.getElementById('bhorn'); if (h) h.click(); } catch (err) {} }
        reset();
      };
      cv.addEventListener('pointerup', end);
      cv.addEventListener('pointercancel', end);
      cv.addEventListener('lostpointercapture', end);
      /* b770: أي رفع إصبع في أي مكان بيفك فرامل اليد — كانت بتفضل عالقة لما الرفع
         يحصل على زرار بياخد الـcapture بدل الكانفس. */
      addEventListener('pointerup', () => { clearTimeout(handT); input.ghand = 0; }, true);
      addEventListener('pointercancel', () => { clearTimeout(handT); reset(); }, true);
      addEventListener('blur', () => { clearTimeout(handT); reset(); });
      addEventListener('pointerup', end, true);          // شبكة أمان: لو الـcapture ضاع
      addEventListener('pointercancel', end, true);
      // شبكة أمان تانية: أحداث اللمس نفسها (بتوصل حتى لو الـpointer اتبلع)
      cv.addEventListener('touchend', end);
      cv.addEventListener('touchcancel', end);
      addEventListener('blur', reset);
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
    if (input.pinGas) { input.pinGas = false; try { input.pinSync && input.pinSync(); } catch (e) {} }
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

  /* b880: زرار «غاز مثبّت» — toggle مش ضغط مستمر. دوسة = يشتغل، دوسة تانية أو أي فرملة = يقف. */
  {
    const pin = document.getElementById('bpin');
    if (pin) {
      const sync = () => pin.classList.toggle('on', !!input.pinGas);
      input.pinSync = sync;
      pin.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        input.pinGas = !input.pinGas; input.pinAt = performance.now();
        if (input.pinGas) armGas();
        sync();
      });
      sync();
    }
  }

  // أول مرة في حياة اللاعب: التلميح على الدواسة. بعد كده مبيظهرش تاني
  let seen = false;
  try { seen = localStorage.getItem('ct4.gasarmed') === '1'; } catch (e) {}
  // «شاف التلميح قبل كده» مش معناه «العربية تتسلّح لوحدها»: التسليح من أزرار
  // السواقة في الجلسة دي بس، وإلا اللاعب الراجع يدخل المدينة والعربية تجري
  /* b743 (مينا): كان لو اللاعب دوّس الدواسة مرة في أي وقت، التلميح مبيظهرش تاني أبدًا
     حتى لو مسح الفلاج. بقى التلميح بيظهر في أول جلسة دايمًا وبيختفي أول دوسة. */
  if (seen) { input.armed = false; }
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
/* أرقام مسار اللمس (b392) */
const TOUCH_MAX = 0.62;      // سقف دوران اللمس = ٦٢٪ من القفل الكامل (كان ١.٠)
const TOUCH_RATE = 6.5;      // معدل التنعيم — ياخد ~٠.٢ ث للوصول للسقف
const DRAG_DEADZONE = 0.08;  // ٨٪ من عرض الشاشة قبل ما السحب يبدأ يلف
/* b881 (مينا): السحب كان بياخد ٠٫٨ دفعة واحدة — العربية كانت بتلف ١٥٠° في نص ثانية
   وتتقلب (قياس: 0→152→353° في ٤٠٠ms). بقى ٠٫٤٢ مع تنعيم، فالسحب بيوجّه بدل ما يلفّح. */
const DRAG_GAIN = 0.42;
const DRAG_RATE = 5.0;       // تنعيم السحب زي تنعيم اللمس (كان بيتطبق فورًا)
let tSteer = 0, dSteer = 0, lastRead = 0;

export function readInput() {
  ensureGasHint();
  const k = input.keys, t = input.touch;
  // autoGas بعد أول لمسة بس — قبل كده صفر، والعربية واقفة مستنية اللاعب.
  // والسقف: لو إحنا على ٦٥ كم/س أو أكتر البنزين التلقائي بيسيب الدواسة
  // أي فرامل أو فرامل يد بتلغي البنزين التلقائي فورًا — كانت الفرامل بتتغلب عليه
  // فالعربية تفضل ماشية ٦٧ ومبتقفش خالص
  // قرار المالك: مفيش بنزين تلقائي خالص — العربية بتتحرك بس طول ما ▲ مضغوط
  // b306: الإيماءات بتتجمع مع الأزرار والمفاتيح — مش بديلة لها
  /* b880 (المالك): «غاز مثبّت» — **مش بنزين تلقائي**. اللاعب بيدوس الزرار مرة، والعربية
     تمشي لحد ما يفرمل أو يدوس تاني. مفيش أي حركة من غير دوسة منه، وقرار المالك
     (مفيش بنزين تلقائي خالص) زي ما هو. */
  input.throttle = (k.up ? 1 : 0) || t.gas || (input.gas ? 1 : 0) || (input.pinGas ? 1 : 0);
  /* b883 (الإدارة/مينا): سقف الغاز المثبّت ٤٥ كم/س — ده وضع مساعدة مش وضع سباق:
     اللي عايز سرعة يدوس البنزين العادي، واللي سايبه شغال عايز يمشي على خط من غير
     ما يفضل ضاغط. ٤٥ كمان بتخفّف الخبطة فالضرر ما يتكدّسش (كان ٢٩٪ عند ٤٫٨ث → ٨٥٪ عند ١٨٫٧ث). */
  if (input.throttle > 0 && input.pinGas) {
    const manual = (k.up ? 1 : 0) || t.gas || (input.gas ? 1 : 0);
    if (!manual && autoGasState.kmh >= autoGasState.cap) input.throttle = 0;
  }
  input.brake = (k.down ? 1 : 0) || t.brake || (input.gbrake || 0);
  // بنزين وفرامل مع بعض (إبهامين على الشاشة) = اللي اتضغط آخر هو اللي يمشي.
  // قبل كده الاتنين كانوا بيوصلوا 1 وده كان بيلخبط الفرملة/الرجوع.
  if (input.throttle > 0 && input.brake > 0) {
    const at = input.touchAt;
    if ((at.brake || 0) >= (at.gas || 0)) input.throttle = 0; else input.brake = 0;
  }
  // يمين = إشارة موجبة: +X هو يمين العربية لما وشها +Z (نظام Babylon الأيسر)،
  // فموجب steer بيلف العجلات ناحية يمين الشاشة. كان معكوس قبل كده.
  /* b392: مسار اللمس منفصل عن الكيبورد. أزرار اللمس كانت بتدي قفل كامل (١.٠) في فريم
     واحد، فالعربية تتقذف مع أول لمسة (شكوى المالك). بقت: سقف ٦٢٪ + منحدر ناعم (~٠.٢ ث)
     + ديدزون للسحب. الكيبورد زي ما هو بالظبط — قفل كامل فوري. */
  const _n = performance.now();
  const rdt = Math.min(0.05, Math.max(0.001, (_n - lastRead) / 1000));
  lastRead = _n;
  const tTarget = ((t.right ? 1 : 0) - (t.left ? 1 : 0)) * TOUCH_MAX;
  tSteer += (tTarget - tSteer) * Math.min(1, rdt * TOUCH_RATE);
  const dragRaw = input.drag || 0;
  const dragTarget = Math.abs(dragRaw) <= DRAG_DEADZONE ? 0
    : Math.sign(dragRaw) * ((Math.abs(dragRaw) - DRAG_DEADZONE) / (1 - DRAG_DEADZONE)) * DRAG_GAIN;
  // b881: تنعيم — السحب ما يقفزش على أقصى زاوية في فريم واحد
  dSteer += (dragTarget - dSteer) * Math.min(1, rdt * DRAG_RATE);
  const dragAdj = dSteer;
  input.steer = ((k.right ? 1 : 0) - (k.left ? 1 : 0)) + tSteer + dragAdj + (input.gsteer || 0);
  input.steer = Math.max(-1, Math.min(1, input.steer));
  input.handbrake = !!(k.hand || t.hand || input.ghand);
  /* b1134 (الإدارة): الزرار كان بياخد كلاس `on` لحظة الضغط بس (وكان بيضيع مع أى release)،
     ومفيش `aria-pressed` خالص — فاللاعب مش شايف إن الفرامل مسحوبة. بقى بيتزامن كل فريم
     مع حالة الفرامل الفعلية (لمس/كيبورد/يدوى)، وفى الإنجليزى كمان. */
  try {
    const bhEl = document.getElementById('bh');
    if (bhEl) {
      /* b1139: الحالة من اللمس أو الكيبورد أو الفلاج — اللمس بيتسجّل فورًا فى pointerdown. */
      const on = !!input.handbrake || !!(input.touch && input.touch.hand) || !!input.ghand;
      if (bhEl.classList.contains('on') !== on) bhEl.classList.toggle('on', on);
      const ap = on ? 'true' : 'false';
      if (bhEl.getAttribute('aria-pressed') !== ap) bhEl.setAttribute('aria-pressed', ap);
      /* b1135: CSS مش بيوصل للخلفية (قاعدة .k بتغلب)، فبنكتب اللون inline — أوضح إشارة ON. */
      /* b1140: لون الخلفية مش بيوصل (قاعدة تانية بتغلبه). إشارة ON مضمونة: ظل inline + نقطة. */
      const wantShadow = on ? 'inset 0 0 0 3px #8fd3ff, 0 0 14px rgba(143,211,255,.9)' : '';
      if (bhEl.style.boxShadow !== wantShadow) bhEl.style.boxShadow = wantShadow;
      if (bhEl.dataset.base === undefined) bhEl.dataset.base = bhEl.textContent || '';
      const wantTxt = on ? (bhEl.dataset.base + ' \u25CF') : bhEl.dataset.base;
      if (bhEl.textContent !== wantTxt) bhEl.textContent = wantTxt;
    }
  } catch (e) {}
  // فرامل قدم أو فرامل يد = البنزين صفر مهما كان مصدره (تلقائي أو يدوي)
  // Moving drift may use held manual throttle; taxi.js still cuts all power at standstill.
  // b880: الفرامل (قدم أو يد) بتفكّ «غاز مثبّت» — اللاعب بيقف لما يفرمل، مش يفضل ماشي
  if (input.brake > 0 || input.handbrake) { input.throttle = 0; if (input.pinGas) { input.pinGas = false; if (input.pinSync) input.pinSync(); } }
  input.turbo = !!(k.turbo || t.turbo || input.gturbo);
  return input;
}
