import { saveKey } from './qa-mode.js';
// الجراج والتقدّم: 8 عربيات + 3 خطوط تعديل × 3 مستويات + 5 طبقات سمعة (من 3.1.0)
const KEY = 'cairo-taxi4.garage.v1';

export const CARS = [
  { id: 'lada',     name: 'لادا ٢١٠٧',        price: 0,    tier: 0, color: '#f2f2ee', power: 1.00, speed: 1.00, grip: 1.00 },
  { id: 'fiat128',  name: 'فيات ١٢٨',         price: 150,  tier: 1, color: '#e8e0c8', power: 1.05, speed: 1.00, grip: 0.97 },
  { id: 'verna',    name: 'هيونداي فيرنا',     price: 250,  tier: 1, color: '#8e9aa8', power: 1.12, speed: 1.08, grip: 1.02 },
  { id: 'camry',    name: 'تويوتا كامري',      price: 500,  tier: 2, color: '#eeeeee', power: 1.25, speed: 1.15, grip: 1.10 },
  { id: 'cerato',   name: 'كيا سيراتو',        price: 600,  tier: 2, color: '#b22222', power: 1.35, speed: 1.20, grip: 1.08 },
  { id: 'wrangler', name: 'جيب رانجلر',        price: 750,  tier: 3, color: '#2e7d32', power: 1.30, speed: 1.10, grip: 1.20 },
  { id: 'mercedes', name: 'مرسيدس W124',      price: 900,  tier: 3, color: '#d9d9d9', power: 1.40, speed: 1.22, grip: 1.15 },
  { id: 'bmw',      name: 'BMW M5',           price: 1250, tier: 4, color: '#1565c0', power: 1.60, speed: 1.32, grip: 1.20 }
];

export const TIERS = [
  { tier: 0, at: 0,    name: 'سواق جديد' },
  { tier: 1, at: 120,  name: 'سواق معروف' },
  { tier: 2, at: 400,  name: 'كابتن الكورنيش' },
  { tier: 3, at: 900,  name: 'أسطورة الشارع' },
  { tier: 4, at: 1800, name: 'ملك الكورنيش' }
];

export const UPG = [
  { id: 'engine',  name: 'الموتور',        per: 0.08, costs: [120, 260, 480] },
  { id: 'gearbox', name: 'الفتيس',         per: 0.05, costs: [100, 240, 440] },
  { id: 'grip',    name: 'الكاوتش والفرامل', per: 0.06, costs: [140, 300, 520] }
];

const read = () => {
  try {
    const v = JSON.parse(localStorage.getItem(saveKey(KEY)) || 'null');
    if (v && v.owned) return v;
  } catch (e) {}
  return { owned: { lada: 1 }, car: 'lada', upg: { engine: 0, gearbox: 0, grip: 0 }, rep: 0 };
};
const write = (v) => { try { localStorage.setItem(saveKey(KEY), JSON.stringify(v)); } catch (e) {} };

export function createGarage(taxi, jobs, hud) {
  const box = document.getElementById('garage');
  const body = box && box.querySelector('.gbody');
  let st = read();
  let lastTrips = 0;

  const car = () => CARS.find((c) => c.id === st.car) || CARS[0];
  const tierOf = (rep) => TIERS.reduce((a, t) => (rep >= t.at ? t : a), TIERS[0]);

  function apply() {
    const c = car();
    const up = st.upg || { engine: 0, gearbox: 0, grip: 0 };
    taxi.setTuning({
      power: c.power * (1 + 0.08 * (up.engine || 0)),
      speed: c.speed * (1 + 0.05 * (up.gearbox || 0)),
      grip: c.grip * (1 + 0.06 * (up.grip || 0))
    });
    taxi.setPaint(c.color);
  }

  function render() {
    if (!body) return;
    const money = jobs.money();
    const t = tierOf(st.rep || 0);
    let h = '<div class="ghead"><div class="gttl">الجراج</div>' +
      '<div class="gmeta">' + t.name + ' · سمعة ' + Math.round(st.rep || 0) + ' · ' + money + ' ج.م</div></div>';
    h += '<div class="gsec">العربيات</div><div class="gcars">';
    for (const c of CARS) {
      const owned = !!st.owned[c.id];
      const sel = st.car === c.id;
      const locked = (st.rep || 0) < TIERS[c.tier].at;
      h += '<div class="gcar' + (sel ? ' sel' : '') + '">' +
        '<i style="background:' + c.color + '"></i>' +
        '<div class="info"><b>' + c.name + '</b>' +
        '<span class="pr' + (locked ? ' lock' : '') + '">' +
          (owned ? (sel ? 'مختارة' : 'جاهزة')
                 : '<em>' + (c.price > 0 ? c.price + ' ج.م' : 'مجانًا') + '</em>' +
                   (locked ? ' · سمعتك ' + Math.round(st.rep || 0) + '/' + TIERS[c.tier].at : '')) +
        '</span></div>' +
        (owned ? (sel ? '' : '<button data-car="' + c.id + '">اختار</button>')
               : (() => {
                   // مش ممكن تشتري (سمعة أو فلوس): الزرار يبان مقفول، والضغط بيقول السبب
                   const afford = c.price <= money;
                   const dim = locked || !afford;
                   return '<button data-buy="' + c.id + '" class="' + (dim ? 'lockb' : '') + '"' +
                     (dim ? ' style="opacity:.42;filter:saturate(.35);cursor:not-allowed" aria-disabled="true"' : '') +
                     '>اشتري</button>';
                 })()) +
        '</div>';
    }
    h += '</div><div class="gsec">التعديلات</div><div class="gupg">';
    for (const u of UPG) {
      const lvl = (st.upg && st.upg[u.id]) || 0;
      const cost = lvl < 3 ? u.costs[lvl] : null;
      h += '<div class="gu"><b class="uname">' + u.name + '</b><span class="dots">' +
        [0, 1, 2].map((i) => '<i class="' + (i < lvl ? 'on' : '') + '"></i>').join('') + '</span>' +
        (cost === null ? '<span class="max">أقصى مستوى</span>'
                       : '<button data-upg="' + u.id + '"' + (cost > money ? ' style="opacity:.42;filter:saturate(.35);cursor:not-allowed" aria-disabled="true"' : '') + '>' + cost + ' ج.م</button>') + '</div>';
    }
    h += '</div>';
    body.innerHTML = h;
  }

  function open() { if (!box) return; render(); box.hidden = false; }
  function close() { if (box) box.hidden = true; }

  if (box) box.addEventListener('click', (e) => {
    const el = e.target.closest('button');
    if (!el) { if (e.target === box) close(); return; }
    if (el.dataset.close) { close(); return; }
    if (el.dataset.car) {
      st.car = el.dataset.car; write(st); apply(); render(); return;
    }
    if (el.dataset.buy) {
      const c = CARS.find((x) => x.id === el.dataset.buy);
      if (!c) return;
      const rep = Math.round(st.rep || 0);
      const need = TIERS[c.tier].at;
      if (rep < need) { if (hud && hud.toast) hud.toast('سمعتك مش كفاية: محتاج سمعة ' + need + ' · عندك ' + rep, 2600, 'warn'); return; }
      if (c.price > jobs.money()) { if (hud && hud.toast) hud.toast('محتاج ' + c.price + ' ج.م · معاك ' + jobs.money() + ' ج.م', 2600, 'warn'); return; }
      if (jobs.spend(c.price)) {
        st.owned[c.id] = 1; st.car = c.id; write(st); apply(); render();
        if (hud && hud.toast) hud.toast('مبروك! ' + c.name + ' بقت بتاعتك', 2200, 'good');
      } else if (hud && hud.toast) hud.toast('محتاج ' + c.price + ' ج.م', 2600, 'warn');
      return;
    }
    if (el.dataset.upg) {
      const u = UPG.find((x) => x.id === el.dataset.upg);
      const lvl = (st.upg && st.upg[u.id]) || 0;
      if (lvl >= 3) return;
      const cost = u.costs[lvl];
      if (cost > jobs.money()) { if (hud && hud.toast) hud.toast('محتاج ' + cost + ' ج.م · معاك ' + jobs.money() + ' ج.م', 2600, 'warn'); return; }
      if (jobs.spend(cost)) { st.upg[u.id] = lvl + 1; write(st); apply(); render(); if (hud && hud.toast) hud.toast(u.name + ' اتظبط', 1800, 'good'); }
    }
  });

  // السمعة بتزيد مع كل مشوار خلص
  function update() {
    const s = jobs.state ? jobs.state() : null;
    if (!s) return;
    if (s.trips > lastTrips) {
      st.rep = (st.rep || 0) + (s.trips - lastTrips) * 10;
      lastTrips = s.trips; write(st);
      if (!box || box.hidden) return;
      render();
    }
  }

  apply();
  return { open, close, update, state: () => st, apply, tier: () => tierOf(st.rep || 0) };
}
