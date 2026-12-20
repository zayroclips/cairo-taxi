// طبقة الميتا: المعرض + الورشة + الشاشة الرئيسية (عملات، ليفل، كؤوس)
// بتقرا الفلوس من محفظة اللعبة (jobs) وبتخزّن المملوك والتطويرات في مفتاح واحد.
import { CLASSIC_CARS, carById } from './cars-data.js';   // b578: بيانات بس، من غير Babylon
import { CARS as GARAGE_CARS } from './garage.js';
import { t as tr, getLang, num, isEn } from './i18n.js';
import { CHALLENGES } from './daily.js';
import { CHALLENGES as PLAYABLE, medalStateOf } from './challenges-data.js';   // b581: بيانات بس، من غير Babylon
const label = (ar, en) => getLang() === 'en' ? en : ar;
const vehicleName = v => label(v.ar, v.en);
const speedCar = goal => CLASSIC_CARS.slice().sort((a,b)=>a.price-b.price).find(c => Math.round(100*c.speed) >= goal+2);
const speedRequirement = goal => { const c = speedCar(goal); return c ? label(`من غير تطوير: ${c.ar} أو عربية أسرع.`, `Stock: ${c.en} or faster.`) : label('محتاجة تطوير موتور.','Requires an engine upgrade.'); };
const driftRequirement = () => label('لف وإنت ضاغط فرامل اليد وماشي لقدّام أسرع من 21.6 كم/س. الوقت بيتجمع.', 'Steer with the handbrake held while moving forward above 21.6 km/h. Time adds up.');

const META_KEY = 'ct4.meta.v1';
const GEMS_KEY = 'ct4.gems.v1';
const TRIPS_KEY = 'ct4.trips.v1';
// سعر شراء قطعة غيار من الورشة — مسار مفتوح دايماً للي معندوش قطعة ولا عربية يشتريها
const PART_PRICE = 60;

const UPGRADES = [
  { id: 'engine',  ar: 'موتور',   en: 'ENGINE',  icon: '', max: 9,  base: 400,  step: 1.22, gate: (lvl) => lvl < 3 ? null : `يفتح مع ليفل ${lvl}` },
  { id: 'nitro',   ar: 'نيتروس',  en: 'NITRO',   icon: '', max: 6,  base: 500,  step: 1.22,  gate: (lvl) => lvl < 2 ? null : `يفتح مع ليفل ${lvl}` },
  { id: 'brakes',  ar: 'فرامل',   en: 'BRAKES',  icon: '', max: 7,  base: 300,  step: 1.22,  gate: (lvl) => lvl < 2 ? null : `يفتح مع ليفل ${lvl}` },
  { id: 'chassis', ar: 'شاسيه',   en: 'CHASSIS', icon: '', max: 6,  base: 480,  step: 1.22, gate: (lvl) => lvl < 4 ? null : `يفتح مع ليفل ${lvl}` }
];

export const VEHICLES = [
  { id: 'private', ar: 'ملكي',      en: 'PRIVATE',  speed: 1.00, accel: 1.00, weight: 1.00, fare: 1.00, price: 0,     gate: 0 },
  { id: 'classic', ar: 'كلاسيك',    en: 'CLASSIC',  speed: 0.92, accel: 0.95, weight: 0.95, fare: 1.05, price: 1500,  gate: 2 },
  { id: 'microbus', ar: 'ميكروباص', en: 'MICROBUS', speed: 0.82, accel: 0.80, weight: 1.35, fare: 1.35, price: 2500, gate: 4 },
  { id: 'tuktuk',  ar: 'توك توك',   en: 'TUK TUK',  speed: 0.58, accel: 0.70, weight: 0.60, fare: 0.80, price: 1200,  gate: 1 },
  { id: 'tricycle', ar: 'تروسيكل',  en: 'TRICYCLE', speed: 0.45, accel: 0.62, weight: 0.55, fare: 0.70, price: 900,  gate: 1 }
];

const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
const write = (k, v) => {
  // b639: JSON.stringify(undefined) بيرجّع undefined وsetItem كانت بتخزّن الفاضي
  if (v === undefined) return;
  try { const j = JSON.stringify(v); if (j == null || j === '') return; localStorage.setItem(k, j); } catch (e) {}
};

function state() {
  const s = read(META_KEY, null) || {};
  const owned = Object.assign({ lada: 1 }, s.owned && typeof s.owned === 'object' ? s.owned : {});
  // Keep ownership from the retired garage without overriding a showroom selection.
  const legacy = read('cairo-taxi4.garage.v1', null);
  for (const id of ['verna', 'camry']) if (legacy?.owned?.[id]) owned[id] = 1;
  return {
    owned,
    upgrades: Object.assign({ engine: 0, nitro: 0, brakes: 0, chassis: 0 }, s.upgrades || {}),
    vehicle: s.vehicle || 'private',
    vehOwned: s.vehOwned && typeof s.vehOwned === 'object' ? s.vehOwned : {},
    car: s.car || 'lada'
  };
}
function save(s) { write(META_KEY, s); }

function trips() { const j = read(TRIPS_KEY, null); return (j && j.trips) || 0; }
function levelOf(t) { return Math.max(1, Math.floor(Math.sqrt(t / 2)) + 1); }
function gems() { return read(GEMS_KEY, 0) || 0; }
function addGems(n) { const g = Math.max(0, gems() + n); write(GEMS_KEY, g); return g; }

function upCost(u, lvl) { return Math.round(u.base * Math.pow(u.step, lvl) / 10) * 10; }
function upLocked(u, lvl, lvlNow) {
  const need = u.gate(lvl + 1);
  if (!need) return null;
  const m = /ليفل (\d+)/.exec(need);
  const needLvl = m ? +m[1] : 0;
  return lvlNow >= needLvl ? null : `${tr('بتفتح مع ليفل')} ${needLvl}`;
}

// نسبة تطوير الورشة = مجموع المستويات / أقصى مجموع
function workshopProgress(s) {
  let have = 0, max = 0;
  for (const u of UPGRADES) { have += s.upgrades[u.id] || 0; max += u.max; }
  return Math.round((have / max) * 100);
}

// التأثيرات الحقيقية اللي اللعبة بتقراها
export function metaEffects() {
  const s = state();
  // العربية اللي اللاعب بيسوقها بتيجي من قايمة المعرض (CLASSIC_CARS) — كانت بتتدوّر في
  // VEHICLES القديمة اللي مالهاش علاقة بالمعرض، فما كانتش بتتلاقى أبدًا وبترجع
  // «ملكي» ×1.00: يعني كل عربية في اللعبة كان سقفها 100 مهما كانت (فيرنا وكامري زي اللادا).
  // اللاعب ممكن يكون معاه عربية من قايمة المعرض (CLASSIC_CARS) أو من قايمة الجراج القديمة
  // (verna · camry · cerato …). الاتنين بيتقروا هنا: قبل كده كان بيقرا CLASSIC بس،
  // فأي عربية من القايمة القديمة كانت بترجع «لادا» ×1.00 وسقفها 100.
  const carId = s.car || 'lada';
  const c = CLASSIC_CARS.find((x) => x.id === carId) || GARAGE_CARS.find((x) => x.id === carId) || carById('lada');
  // المركبة المختارة (توك توك · ميكروباص …) بتعدّل الأجرة، ولازم تتوصّل للعبة
  const v = VEHICLES.find((x) => x.id === s.vehicle) || VEHICLES[0];
  const up = s.upgrades;
  return {
    power: c.power * (1 + 0.06 * up.engine),
    speed: c.speed * (1 + 0.035 * up.engine),
    grip: c.grip * (1 + 0.02 * up.brakes),
    nitroSec: 3 + 0.55 * up.nitro,
    nitroMul: 1 + 0.12 * up.nitro,
    brakeMul: 1 + 0.15 * up.brakes,
    damageMul: Math.max(0.25, 1 - 0.05 * up.chassis),
    fareMul: v.fare,
    vehicle: c.id,
    car: s.car
  };
}

export function createMeta(jobs, taxi, opts) {
  const root = document.createElement('div');
  root.id = 'metaRoot';
  root.className = 'meta-root';
  document.body.appendChild(root);
  let screen = null;

  const css = document.createElement('style');
  css.textContent = `
  .meta-root{position:fixed;inset:0;z-index:60;display:none;background:linear-gradient(180deg,#0b1118 0%,#131c26 55%,#0d141b 100%);color:#e9f0f6;font-family:Cairo,system-ui,Tahoma,sans-serif;direction:rtl;overflow:hidden}
  .meta-root.on{display:block}
  /* إنجليزي: نفس الشاشات بتتقلب LTR من غير ما تتكسر */
  html[dir="ltr"] .meta-root{direction:ltr}
  html[dir="ltr"] .m-back{transform:scaleX(-1)}
  html[dir="ltr"] .m-tag{left:auto;right:6px}
  html[dir="ltr"] .m-logo span{letter-spacing:2px}
  html[dir="ltr"] .m-hd h2{text-align:left}
  html[dir="ltr"] .m-mode small{text-align:left}
  .meta-wrap{position:absolute;inset:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:10px 12px 34px}
  /* ديسكتوب: عمود 760px في النص. موبايل: عرض الشاشة ناقص 24px (12px من كل ناحية). */
  @media (min-width:820px){.meta-wrap{padding-left:calc(50vw - 380px);padding-right:calc(50vw - 380px)}}
  .m-bar{display:flex;align-items:center;gap:8px;margin-bottom:10px}
  .m-pill{display:flex;align-items:center;gap:6px;background:#16202b;border:1px solid #22303d;border-radius:999px;padding:6px 11px;font-weight:700;font-size:13px}
  .m-pill b{font-size:14px}.m-pill small{color:#8fa4b8;font-size:10px;margin-inline-start:2px}
  /* حاوية المبلغ: RTL + عزل، والترتيب المنطقي دايمًا «رقم ثم عملة» */
  .amt{direction:rtl;unicode-bidi:isolate;display:inline-block;white-space:nowrap}
  .m-coin{color:#ffd166}.m-gem{color:#7ee0ff}
  .m-icon{width:30px;height:30px;border-radius:9px;background:#16202b;border:1px solid #22303d;display:grid;place-items:center;font-size:14px}
  .m-logo{text-align:center;margin:6px 0 12px}
  .m-logo h1{margin:0;font-size:26px;letter-spacing:.5px;font-weight:800}
  .m-logo span{display:block;font-size:11px;color:#8fa4b8;letter-spacing:3px;margin-top:2px}
  .m-round{display:flex;justify-content:center;gap:14px;margin:6px 0 14px}
  .m-round button{width:76px;height:76px;border-radius:50%;border:2px solid #2b3d4e;background:radial-gradient(circle at 50% 30%,#1d2a37,#111a23);color:#e9f0f6;font:700 11px Cairo,system-ui;display:grid;place-items:center;gap:2px;cursor:pointer}
  .m-round button span{font-size:22px;line-height:1}
  .m-round button:disabled{opacity:.55}
  .m-lvl{background:#141e28;border:1px solid #22303d;border-radius:14px;padding:10px 12px;margin-bottom:10px}
  .m-lvl .row{display:flex;justify-content:space-between;font-size:12px;color:#9fb3c6;margin-bottom:6px}
  .m-prog{height:9px;border-radius:999px;background:#0c141c;overflow:hidden;border:1px solid #1d2a37}
  .m-prog i{display:block;height:100%;background:linear-gradient(90deg,#39d98a,#7ee0ff)}
  .m-grid{display:grid;grid-template-columns:1fr 1fr;gap:9px}
  .m-card{background:#141e28;border:1px solid #22303d;border-radius:14px;overflow:hidden;display:flex;flex-direction:column}
  .m-card .ph{position:relative;background:#141e28}.m-card .ph::after{content:'';position:absolute;inset:0;box-shadow:inset 0 0 22px 10px #141e28;pointer-events:none}
  .m-card .ph img{display:block;width:100%;height:auto}
  .m-card .body{padding:7px 9px 9px}
  .m-card .nm{font-weight:800;font-size:13px;display:block;line-height:1.25}
  .m-card .nm em{display:block;font-style:normal;font-size:9px;color:#8fa4b8;letter-spacing:.6px;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .m-card .pr{font-size:12px;color:#ffd166;font-weight:800;margin-top:3px}
  .m-dots{display:flex;gap:3px;margin-top:4px}
  .m-dots i{width:6px;height:6px;border-radius:50%;background:#2b3d4e}
  .m-dots i.on{background:#ff9f43}
  .m-tag{position:absolute;top:6px;left:6px;font-size:10px;font-weight:800;padding:2px 7px;border-radius:999px}
  .m-tag.own{background:#39d98a;color:#06251a}
  .m-tag.lock{background:#1c2a36;color:#9fb3c6;border:1px solid #2b3d4e}
  .m-btn{display:block;margin:9px auto 0;width:auto;min-width:120px;padding:9px 22px;border:0;border-radius:10px;font:800 13px Cairo,system-ui;background:#39d98a;color:#06251a;cursor:pointer}
  .m-btn:disabled{background:#1c2a36;color:#7d8f9f}.m-btn.lockbtn{background:#1c2a36;color:#9fb3c6;border:1px solid #2b3d4e}
  /* b343: الهيدر ثابت — كان بيسكرول مع المحتوى، فزرار الرجوع كان بيختفي في أي شاشة أطول من الشاشة */
  .m-hd{display:flex;align-items:center;gap:8px;margin:2px 0 10px;position:sticky;top:0;z-index:6;background:#0b1118;box-shadow:0 -22px 0 0 #0b1118,0 1px 0 #1b2733;padding:8px 0 8px;margin-top:-6px}
  .m-hd h2{font-size:16px;margin:0;flex:1}
  .m-play{flex:0 0 auto;min-height:30px;padding:0 14px;border-radius:9px;border:1px solid #39d98a;background:rgba(57,217,138,.16);color:#9ff3c6;font:800 12px Cairo,system-ui;cursor:pointer}
  .m-play:hover{background:rgba(57,217,138,.28)}
  /* b677 (المالك): الزر الأخضر كان شكله تاب مختار والعنوان بيقول حاجة تانية — بقى زر محايد */
  .m-hdbtn{flex:0 0 auto;min-height:34px;padding:0 14px;border-radius:10px;border:1px solid #35506b;background:#16222e;color:#cfe6ff;font:800 12px Cairo,system-ui;cursor:pointer}
  /* b472: زرار القائمة الرئيسية في كل هيدر — ٤٤×٤٤ زي زرار الرجوع */
  .m-hdhome{min-width:44px;height:44px;flex:0 0 auto;padding:0 12px;display:grid;place-items:center;font-size:13px;line-height:1;border-color:#2b3d4e;background:#16202b;color:#e9f0f6;-webkit-tap-highlight-color:transparent;touch-action:manipulation;white-space:nowrap}
  /* b343: ٤٤×٤٤ = أصغر هدف لمس مقبول على الموبايل (كان ٣٤×٣٤) */
  .m-back{width:44px;height:44px;flex:0 0 44px;border-radius:12px;border:1px solid #2b3d4e;background:#16202b;color:#e9f0f6;font-size:17px;cursor:pointer;display:grid;place-items:center;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
  /* صف التطوير: سطر واحد. أيقونة + اسم + شريط المستوى تحته + السعر + زرار 110px. */
  .m-up{display:flex;align-items:center;gap:10px;background:#141e28;border:1px solid #22303d;border-radius:12px;padding:6px 10px;margin-bottom:8px;min-height:56px;max-height:64px}
  .m-challenge-list .m-playable{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"name play" "desc play" "meta play";align-items:center;gap:2px 10px;min-height:0;max-height:none;padding:10px 12px;overflow:hidden}
  .m-playable > bdi{grid-area:name;font-size:13px;line-height:1.35;white-space:normal;overflow-wrap:anywhere;min-width:0}
  .m-playable > small{grid-area:desc;font-size:11px;line-height:1.45;color:#93a9bf;min-width:0;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .m-playable > small + small{grid-area:meta;-webkit-line-clamp:none;display:block;margin-top:2px;color:#c2d2e3}
  .m-playable > .m-play{grid-area:play;align-self:center;justify-self:end;flex:0 0 auto}
  .m-up .ic{flex:0 0 34px;width:34px;height:34px;border-radius:10px;background:#1b2733;display:grid;place-items:center;font-size:16px}
  .m-up .tx{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:3px}
  .m-up .tx > b{font-size:13px;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .m-up .lvlrow{display:flex;align-items:center;gap:6px;margin:7px 0 0}
  .m-up .lvlrow .bar{flex:1;height:4px;border-radius:999px;background:#0c141c;border:1px solid #1d2a37;overflow:hidden}
  .m-up .lvlrow .bar i{display:block;height:100%;background:#7ee0ff}
  .m-up .lvlrow b{font-size:10px;color:#9fb3c6;min-width:30px;text-align:end}
  .m-up .lock{font-size:10px;color:#ff9f43;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .m-up .pr{flex:0 0 auto;font-size:12px;font-weight:800;color:#ffd166;white-space:nowrap}
  .m-up .buy{flex:0 0 auto;margin:0}
  .m-up .buy button{width:110px;border:0;border-radius:10px;padding:8px 0;font:800 12px Cairo,system-ui;background:#ffd166;color:#2a1d00;cursor:pointer}
  /* b677: كان بلوك رمادي واخد نص الصف — بقى شيب صغير */
  .m-up .buy button:disabled,.m-up .buy button.is-blocked{background:#1c2a36;color:#9fb3c6;width:88px;padding:6px 4px;font-size:10.5px;line-height:1.2;white-space:normal}
  /* الإنجليزي: العملة بعد الرقم في كل مكان (كانت بتتقلب لـ«EGP 400» بسبب اتجاه السطر) */
  html[lang="en"] .m-pill b,html[lang="en"] .pr,html[lang="en"] .lock{unicode-bidi:isolate}
  html[lang="en"] .m-pill b,html[lang="en"] .pr{direction:ltr}
  .m-up.m-repair{max-height:none}
  /* ديسكتوب: الجراج وقايمة التحديات على عمودين ≥١٠٢٤ وثلاثة ≥١٤٤٠ (الموبايل زي ما هو) */
  /* b705 (مينا): في الأفقي (٣٩٠ ارتفاع) كارت الحلبات كان بيبدأ عند y=450 — تحت الطيّة.
     تخطيط مضغوط: لوجو أصغر، صفوف ٣ أعمدة، وشبكة الحلبات ٣×٢ عشان تطلع فوق. */
  @media (max-height:430px){
    .meta-wrap{padding:6px 10px 10px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:6px;align-content:start}
    .meta-wrap > *{min-width:0}
    .meta-wrap > .m-logo{grid-column:1 / -1}
    .meta-wrap > .m-round{grid-column:1 / -1}
    .meta-wrap > .m-bar,.meta-wrap > .m-lvl{grid-column:1 / -1;grid-row:1}
    .meta-wrap > .m-logo{grid-row:2}
    .meta-wrap > .m-round{grid-row:3}
    .meta-wrap > .m-grid:nth-of-type(1){grid-row:4;grid-column:1}
    .meta-wrap > .m-grid:has(#trackPick){grid-row:4;grid-column:2}
    .meta-wrap > .m-grid:has(#trackPick) small{display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden}
    .meta-wrap .m-logo h1{font-size:20px;line-height:1.05;margin:0}
    .meta-wrap .m-logo{margin:0 0 4px}
    .meta-wrap .m-round{margin:0 0 4px}
    .meta-wrap .m-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:6px}
    .meta-wrap .m-grid[style*="grid-template-columns:1fr"]{grid-template-columns:1fr}
    #trackPick{grid-template-columns:repeat(3,minmax(0,1fr)) !important;gap:6px !important}
    #trackPick button{min-height:44px !important;padding:5px 6px !important}
    #trackPick button b{font-size:12.5px !important}
    #trackPick button i{font-size:11.5px !important}
  }
  /* b721: زرار Rush كان ٥٦×٣٠ — أصغر من حد اللمس */
  #rushPlay{min-height:44px;min-width:64px}
  @media (min-width:1024px){.meta-wrap .m-grid{grid-template-columns:repeat(2,1fr)}.m-challenge-list{display:grid;grid-template-columns:1fr 1fr;gap:4px 16px}.m-challenge-list li{margin:0}}
  @media (min-width:1440px){.meta-wrap .m-grid{grid-template-columns:repeat(3,1fr)}.m-challenge-list{grid-template-columns:1fr 1fr 1fr}}
  .m-up.m-repair .lock{white-space:normal;overflow:visible}
  .m-up.m-repair .lock .partbuy{min-height:32px;padding:0 12px;border-radius:10px;border:1px solid #2b3d4e;background:#1f2d3b;color:#7ee0ff;font:800 11px/1 Cairo,system-ui;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
  .daily-card{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;background:#141e28;border:1px solid #22303d;border-radius:12px;padding:10px 12px;margin-bottom:8px;overflow-wrap:anywhere}
  .daily-card .top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;min-width:0}
  .daily-card .tx{display:grid;gap:3px;min-width:0;font-size:13px}
  .daily-card .tx small{color:#9fb3c6;font-size:11px}
  .daily-card .m-icon{flex:0 0 30px}
  .daily-card .lvlrow{display:flex;align-items:center;gap:8px;width:100%;min-width:0}
  .daily-card .lvlrow .bar{flex:1;min-width:0;height:6px;background:#0c141c;border:1px solid #273b4e;border-radius:999px;overflow:hidden}
  .daily-card .lvlrow .bar i{display:block;height:100%;background:#7ee0ff}
  .daily-card .lvlrow b{flex:0 0 auto;color:#9fb3c6;font-size:11px}
  .daily-card .buy button{max-width:100%;border:0;border-radius:10px;padding:8px 14px;font:800 12px Cairo,system-ui;background:#ffd166;color:#2a1d00;cursor:pointer;white-space:normal}
  .daily-card .buy button:disabled{background:#1c2a36;color:#9fb3c6;cursor:default}
  .m-veh{display:flex;flex-wrap:wrap;gap:7px;padding-bottom:4px;margin-bottom:10px}
  /* موبايل: صفين ٣+٣ بدل ما النص يتكسر عشوائي */
  /* b677 (المالك): ٥ عربيات في شبكة ٣ أعمدة = صف تاني متزحزح وفراغ على الشمال — بقى سكرول أفقي */
  @media (max-width:560px){.m-veh{display:flex;flex-wrap:nowrap;overflow-x:auto;gap:8px;padding-bottom:6px}.m-veh button{flex:0 0 auto;min-width:104px;width:auto}}
  .m-veh button{flex:0 0 auto;min-height:44px;border:1px solid #22303d;background:#141e28;color:#cfe0ee;border-radius:12px;padding:6px 14px;font:700 12.5px Cairo,system-ui;cursor:pointer;text-align:center}
  .m-veh button.on{border-color:#39d98a;color:#39d98a}
  .m-veh button small{display:block;color:#7d8f9f;font-size:9px;margin-top:2px}
  .m-vnote{font-size:10.5px;color:#9fb3c6;margin:-2px 2px 10px}
  .m-vnote b{color:#ffd166}
  .m-modes{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:10px}
  .m-mode{background:#141e28;border:1px solid #22303d;border-radius:14px;padding:11px;min-height:74px;display:flex;flex-direction:column;justify-content:space-between}
  .m-mode b{font-size:12px}
  .m-mode small{color:#7d8f9f;font-size:10px}
  .m-soon{align-self:flex-start;font-size:9px;font-weight:800;color:#8fa4b8;background:#1c2a36;border:1px solid #2b3d4e;border-radius:999px;padding:2px 7px}
  /* z-index أعلى من .meta-root (٦٠): من غيره التوست كان بيرسم تحت طبقة الميتا ومحدش بيشوفه.
     عرض max-content عشان مايتقفلش في نص الشاشة، وتحط تحت سطر الليفل مباشرة عشان مايغطيش البار ولا أي زرار. */
  .m-toast{position:fixed;top:160px;right:50%;transform:translateX(50%);width:max-content;max-width:min(80vw,420px);text-align:center;background:#1d2a37;border:1px solid #2b3d4e;color:#e9f0f6;padding:9px 14px;border-radius:12px;font-size:12px;font-weight:700;opacity:0;transition:opacity .2s;z-index:70;pointer-events:none}
  .m-toast.on{opacity:1}
  .m-veh button:disabled:not(.on){opacity:.65;cursor:not-allowed}
  .m-challenge-list{list-style:none;padding:0;margin:14px 0}.m-challenge-list li small,.m-challenge-list li .m-soon{display:block;margin-top:5px}
  .m-confirm{width:min(360px,calc(100vw - 28px));max-width:none;margin:auto;padding:20px;border:1px solid #4b5e72;border-radius:16px;background:#0b1a22;color:#eaf2f5;font:inherit;direction:inherit}
  .m-confirm::backdrop{background:rgba(4,10,16,.78)}
  .m-confirm h2{margin:0 0 10px;font-size:20px}.m-confirm .item{font-weight:700;overflow-wrap:anywhere}
  .m-confirm dl{display:grid;grid-template-columns:1fr auto;gap:8px 12px;margin:16px 0}.m-confirm dd{margin:0;font-weight:800;unicode-bidi:isolate}
  .m-confirm .actions{display:flex;gap:8px}.m-confirm button{flex:1;padding:10px 6px;border:1px solid #4b5e72;border-radius:9px;background:#172933;color:inherit;font:inherit;cursor:pointer}
  .m-confirm [data-confirm]{background:#ffd166;color:#091119;border-color:#ffd166;font-weight:800}

  `;
  document.head.appendChild(css);

  root.setAttribute('data-no-i18n', ''); // Meta renders its strings; never translate an already-localized dom tree.
  /* b457: كل تحديث (شراء أو الـinterval) كان بيعمل innerHTML من الأول ويرجّع السكرول لفوق */
  /* b467: السكرول بيتحفظ لكل شاشة على حدة — قبل كده كان رقم واحد بيتصفّر عند الفتح،
     فقفل الجراج وفتحه تاني كان بيرجّع اللاعب لأول الصفحة. */
  const scrollMem = Object.create(null);
  let scrollKey = 'home';
  root.addEventListener('scroll', (e) => { const sc = e.target; if (sc && typeof sc.scrollTop === 'number' && sc.scrollTop) scrollMem[scrollKey] = sc.scrollTop; }, true);
  new MutationObserver(() => {
    const want = scrollMem[scrollKey] || 0;
    if (!want) return;
    const els = root.querySelectorAll('*');
    for (let i = 0; i < els.length; i++) {
      const el = els[i];
      if (el.scrollHeight > el.clientHeight + 4) { if (Math.abs(el.scrollTop - want) > 2) el.scrollTop = want; break; }
    }
  }).observe(root, { childList: true, subtree: true });   /* b469: المحتوى بيتبني على مراحل جوه .meta-wrap */
  const money = () => (jobs && jobs.money ? jobs.money() : 0);
  // التوست لازم يعيش برّه root: كل رندر بيعمل root.innerHTML = '' فيمسحه قبل ما اللاعب يشوفه
  const toast = (t) => {
    let el = document.querySelector('body > .m-toast');
    if (!el) { el = document.createElement('div'); el.className = 'm-toast'; document.body.appendChild(el); }
    el.textContent = t; el.classList.add('on');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 2200);
  };

  /* b472 (المالك): «بدخل الجراج والورشة ومش بعرف ارجع القائمة الرئيسية تاني».
     كل شاشات الميتا كانت بتقفل على السواقة بس، والقائمة الرئيسية (اللوبي) ملهاش طريق
     غير زرار جوّه قايمة الوقفة. بقى في كل هيدر زرار ⌂ بيرجّع للقائمة في ضغطة،
     وفي الشاشة الرئيسية زرار كبير بالكلام بدل الرمز. */
  const hdMenu = () => '<button class="m-hdbtn m-hdhome" data-go="menu" aria-label="' + label('القائمة الرئيسية', 'Main menu') + '" title="' + label('القائمة الرئيسية', 'Main menu') + '">⌂ ' + label('القائمة الرئيسية', 'Main menu') + '</button>';
  function mainMenu() { close(); if (opts && opts.onMainMenu) opts.onMainMenu(); }

  function bar() {
    const t = trips(), lvl = levelOf(t);
    const nextAt = 2 * Math.pow(lvl, 2);
    const prevAt = 2 * Math.pow(lvl - 1, 2);
    const pct = Math.max(0, Math.min(100, Math.round(((t - prevAt) / Math.max(1, nextAt - prevAt)) * 100)));
    return `<div class="m-bar">
      <div class="m-pill"><span class="m-coin">🪙</span><b class="amt">${num(money())} ${label('ج.م', 'EGP')}</b></div>
      <div class="m-pill"><span class="m-gem"><svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" style="display:inline-block;vertical-align:-2px"><path fill="currentColor" d="M21.7 6.3a5.2 5.2 0 0 1-6.6 6.6l-7.4 7.4a2.1 2.1 0 0 1-3-3l7.4-7.4a5.2 5.2 0 0 1 6.6-6.6l-3 3 2.4 2.4z"/></svg></span><b>${num(gems())}</b><small>${label('قطع غيار', 'Parts')}</small></div>
      <div style="flex:1"></div>
      <div class="m-icon"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" style="display:inline-block;vertical-align:-3px"><path fill="currentColor" d="M3 5.5A1.5 1.5 0 0 1 4.5 4h15A1.5 1.5 0 0 1 21 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5zM5 7.2v10.3h14V7.2l-7 4.6z"/></svg></div><div class="m-icon">⚙</div>
    </div>
    <div class="m-lvl">
      <div class="row"><span>${label('ليفل', 'Level')} <span dir="ltr" style="unicode-bidi:isolate">${num(lvl)}</span></span><span><span dir="ltr" style="unicode-bidi:isolate">${num(pct)}%</span> ${label('لليفل الجاي', 'to next level')}</span></div>
      <div class="m-prog"><i style="width:${pct}%"></i></div>
    </div>`;
  }

  function home() {
    const s = state();
    const lvl = levelOf(trips());
    root.innerHTML = `<div class="meta-wrap">${bar()}
      <div class="m-logo"><h1>${label('تاكسي القاهرة','CAIRO TAXI')}</h1></div>
      <div class="m-round">
        <button data-go="workshop"><span>🛠</span>${label('الورشة', 'Workshop')}</button>
        <button data-go="showroom"><span>🏛</span>${label('المعرض', 'Showroom')}</button>
      </div>
      <div class="m-grid">
        <div class="m-mode" data-go="daily" style="cursor:pointer"><b>${label('تحدي اليوم', 'Daily Challenge')}</b><small>${D() && D().label ? D().label() : ''}</small><button class="m-soon m-play" type="button" data-go="daily" style="color:#39d98a;border-color:#39d98a">${label('العب', 'Play')}</button></div>
        <div class="m-mode"><b>${label('تحدي الزمن', 'Time Trial')}</b><small>${label('من قايمة الإيقاف المؤقت','From the pause menu')}</small></div>
      </div>
      <div style="height:10px"></div>
      <div class="m-grid" style="grid-template-columns:1fr">
        <div class="m-mode">
          <b>${label('الحلبات', 'Tracks')}</b>
          <small>${label('اضغط على حلبة تفتحها وتبدأ عليها — اللعبة بتعيد التحميل', 'Tap a track to open it and start there — the game reloads')}</small>
          <div id="trackPick" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:9px"></div>
        </div>
      </div>
      <div style="height:10px"></div>
      <div class="m-grid" style="grid-template-columns:1fr">
        <div class="m-mode">
          <b>${label('كأس المدينة','City Cup')}</b>
          <small>${label('٣ سباقات · نقاط 10/6/4/2 · مكافأة 200 في الآخر','3 races · 10/6/4/2 points · 200 bonus at the end')}</small>
          <div id="cupLine" style="font-size:12px;opacity:.9;margin:6px 0 4px"></div>
          <button class="m-play" type="button" id="cupBtn" style="color:#ffd75a;border-color:#ffd75a;min-height:44px">${label('ابدأ / كمّل الكأس','Start / continue cup')}</button>
        </div>
      </div>
      <div style="height:10px"></div>
      <div class="m-grid" style="grid-template-columns:1fr">
        <div class="m-mode"><b>${getLang() === 'en' ? carById(s.car).en : `<span dir="rtl" style="unicode-bidi:isolate">${carById(s.car).ar}</span>`}</b><small>${tr('عربيتك دلوقتي')} · ${label('ليفل', 'Level')} <span dir="ltr" style="unicode-bidi:isolate">${num(lvl)}</span></small><span class="m-soon">${VEHICLES.find((v) => v.id === s.vehicle) ? vehicleName(VEHICLES.find((v) => v.id === s.vehicle)) : ''}</span></div>
      </div>
      <div style="height:10px"></div>
      <!-- «كمّل» بقى في قايمة الوقفة بس (كان هنا زرار Resume تاني بيتلخبط معاه) -->
      <div style="height:6px"></div>
      <button class="m-btn" data-go="close">${label('كمّل اللعب', 'Resume')}</button>
      <div style="height:8px"></div>
      <button class="m-btn" data-go="menu" style="background:#16202b;color:#e9f0f6;border:1px solid #2b3d4e">${label('القائمة الرئيسية', 'Main menu')}</button>
    </div>`;
    /* b629 (المالك): شبكة ٢×٣ لاختيار الحلبة — اسم + أفضل زمن، والمختارة واضحة،
       والضغط بيفتح الحلبة (reload) زي ما الخطة قالت. */
    try {
      const tp = root.querySelector('#trackPick');
      const rc = opts && opts.race ? opts.race() : null;
      /* b718: مدخل Checkpoint Rush */
      try {
        const rb = root.querySelector('#rushPlay');
        if (rb) rb.onclick = () => { try { close(); rc.startRush(1); } catch (e) {} };
      } catch (e) {}
      /* b714 (خطة كلود #٧): كارت الكأس — الجولة والنقاط وزرار البدء/الإكمال */
      try {
        const cl = root.querySelector('#cupLine'), cb = root.querySelector('#cupBtn');
        const cs = rc && rc.cupState ? rc.cupState() : null;
        if (cl) cl.textContent = cs ? (getLang() === 'en' ? ('Round ' + Math.min(cs.round + 1, cs.rounds) + '/' + cs.rounds + ' · ' + cs.total + ' pts') : ('الجولة ' + Math.min(cs.round + 1, cs.rounds) + '/' + cs.rounds + ' · ' + cs.total + ' نقطة')) : (getLang() === 'en' ? 'Not started' : 'مش متبدأ');
        if (cb && rc && rc.startCup) cb.onclick = () => { try { close(); rc.startCup(); } catch (e) {} };
      } catch (e) {}
      if (tp && rc && rc.tracks) {
        const cur = rc.trackId ? rc.trackId() : null;
        const en = getLang() === 'en';
        rc.tracks().forEach((t) => {
          const b = document.createElement('button');
          b.type = 'button';
          const best = rc.bestFor ? rc.bestFor(t.id) : null;
          const sel = t.id === cur;
          b.innerHTML = '<b style="display:block;font-size:13.5px;font-weight:800">' + (sel ? '✓ ' : '') + (en ? t.en : t.ar) + '</b>'
            + '<i style="display:block;font-style:normal;font-size:12px;margin-top:2px;opacity:.9">' + (best == null ? '—' : (Math.round(best * 10) / 10) + (en ? ' s' : ' ث')) + '</i>';
          b.style.cssText = 'display:block;width:100%;padding:8px 9px;border-radius:11px;text-align:center;font-family:Cairo,system-ui;cursor:pointer;min-height:52px;'
            + (sel ? 'border:2px solid #39d98a;background:rgba(57,217,138,.18);color:#eafff4;' : 'border:1px solid rgba(140,200,255,.3);background:rgba(16,26,38,.92);color:#dbeaff;');
          b.onclick = () => { try { rc.setTrack(t.id); } catch (e) {} try { location.reload(); } catch (e) {} };
          tp.appendChild(b);
        });
      }
    } catch (e) {}

    wire();
  }

  function couponPct() {
    try { const v = JSON.parse(localStorage.getItem('ct4.coupon.v1') || 'null'); return v && v.percent ? v.percent : 0; } catch (e) { return 0; }
  }
  function carPrice(c) { const p = couponPct(); return p ? Math.round(c.price * (1 - p / 100)) : c.price; }
  // «محتاج ٣٠٬٠٠٠ ج.م كمان» بالعربي، و«Need 30,000 EGP more» بالإنجليزي —
  // «كمان» لوحدها بتترجم "another" وبتطلع جملة مكسّرة في الإنجليزي
  function needMore(c) {
    const n = (carPrice(c) - money());
    return getLang() === 'en' ? `Need ${n} EGP more` : `${tr('محتاج')} ${num(n)} ${tr('ج.م')} ${tr('كمان')}`;
  }

  function showroom() {
    const s = state();
    /* b1025 (الإدارة): المعرض بيعرض ٨ عربيات بس — الباقي (٢٢) بيفضل في الزحمة.
       القايمة في مكان واحد، وزيادة عربية = سطر واحد. */
    const GALLERY = ['taxi', 'lada', 'polonez', 'shahin', 'ashrteen', 'benz', 'e30', 'prem1', 'fiat', 'microbus'];   // b1044: العشرة (فيات ١٢٨ + ميكروباص)
    const cards = CLASSIC_CARS.filter((c) => GALLERY.includes(c.id)).sort((a,b) => a.price-b.price).map((c) => {
      const owned = !!s.owned[c.id];
      const driving = s.car === c.id;
      const dots = Array.from({ length: 5 }, (_, i) => `<i class="${i < c.rarity ? 'on' : ''}"></i>`).join('');
      return `<div class="m-card">
        <div class="ph">

          <img src="thumbs/${c.thumb || c.id}.png" alt="${getLang() === 'en' ? c.en : c.ar}" loading="lazy">
          <span class="m-tag ${owned ? 'own' : 'lock'}">${owned ? (driving ? tr('عربيتك') : tr('معاك')) : (getLang() === 'en' ? 'Not owned' : tr('مقفولة'))}</span>
        </div>
        <div class="body">
          <div class="nm">${getLang() === 'en'
            ? `<span>${c.en}</span>`   /* في الإنجليزي مفيش سطر عربي تحت الاسم (كان ١٢ اسم عربي ظاهر) */
            : `<span dir="rtl" style="unicode-bidi:isolate">${c.ar}</span><em>${c.en}</em>`}</div>

          <div class="pr"${owned ? ' style="display:none"' : ''}>${carPrice(c) < c.price
            ? `<s style="opacity:.45;font-size:11px;font-weight:600">${num(c.price)} ${tr('ج.م')}</s> <b style="color:#39d98a">${num(carPrice(c))} ${tr('ج.م')}</b> <span style="font-size:10px;color:#39d98a">−${num(couponPct())}%</span>`
            : `${num(c.price)} ${tr('ج.م')}`}</div>
          <small>${label('السرعة القصوى بدون تطوير', 'Stock top speed')}: <bdi dir="ltr">${num(Math.round(c.speed*100))} ${label('كم/س','km/h')}</bdi></small>
          <div class="m-dots">${dots}</div>
          ${owned
            ? `<button class="m-btn" data-drive="${c.id}" ${driving ? 'disabled' : ''}>${driving ? tr('عربيتك') : tr('انزل بيها')}</button>`
            : (money() < carPrice(c)
                ? `<div class="short" style="font-size:10.5px;color:#ff9b6a;margin-top:2px">${needMore(c)}</div><button class="m-btn lockbtn" data-try="${c.id}" disabled style="opacity:.55;cursor:not-allowed">${tr('مقفولة')}</button>`
                : `<button class="m-btn" data-buy="${c.id}">${tr('اشتري')}</button>`)}
        </div>
      </div>`;
    }).join('');
    root.innerHTML = `<div class="meta-wrap">${bar()}
      <div class="m-hd"><button class="m-back" data-go="home">→</button><h2>${getLang() === 'en' ? label('المعرض', 'Showroom') : 'المعرض'}</h2><button class="m-hdbtn" data-go="workshop">${label('الورشة','Workshop')}</button>${hdMenu()}</div>
      <div class="m-grid">${cards}</div>
      <div style="height:12px"></div>
    </div>`;
    wire();
  }

  function workshop() {
    const s = state();
    const lvl = levelOf(trips());
    const prog = workshopProgress(s);
    // المركبة بتعدّل الأجرة — من غير السطر ده اللاعب بيدفع ٢٥٠٠ ج.م على حاجة مش شايف فايدتها
    const curVeh = VEHICLES.find((x) => x.id === s.vehicle) || VEHICLES[0];
    const farePct = Math.round((curVeh.fare - 1) * 100);
    const vehNote = farePct === 0 ? '' : `<div class="m-vnote">${vehicleName(curVeh)} · ${tr('الأجرة')} <b dir="ltr" style="unicode-bidi:isolate">${farePct > 0 ? '+' : ''}${num(farePct)}%</b></div>`;
    const en = getLang() === 'en';
    const veh = VEHICLES.map((v) => {
      const on = s.vehicle === v.id, owned = !v.price || !!s.vehOwned[v.id];
      const levelLocked = !owned && lvl < v.gate, short = !owned && money() < v.price;
      const requirement = v.price ? label(`ليفل ${num(v.gate)} · ${num(v.price)} ج.م`, `Level ${num(v.gate)} · ${num(v.price)} EGP`) : label('مجانًا','Free');
      return `<button data-veh="${v.id}" class="${on ? 'on' : ''}" ${on || levelLocked || short ? 'disabled' : ''}>${vehicleName(v)}<small>${requirement}</small><small>${on ? label('مختارة','Selected') : owned ? label('مملوكة','Owned') : levelLocked ? label('الليفل مش كفاية','Level too low') : short ? label('مش كفاية في المحفظة','Not enough in your wallet') : ''}</small></button>`;
    }).join('');
    const parts = gems();
    const damage = opts?.damage?.() || 0;
    // التصليح: قطعة غيار لو معاه = مجاني، وإلا نسبة الضرر × ٢ ج.م من المحفظة (٥٠% = ١٠٠ ج.م)
    const repairInfo = damage > 0 ? (en ? `Damage: ${num(Math.round(damage * 100))}%` : `الضرر: ${Math.round(damage * 100)}%`) : (en ? 'No damage' : 'العربية سليمة');
    // الزرار بيفضل قابل للضغط حتى وهو مقفول، عشان اللاعب ياخد سبب واضح بدل ما الضغط يعدي ساكت
    const repairLocked = damage <= 0;
    // الزرار نفسه يتقفل ويقول السبب — نفس سلوك صفوف التطوير
    // b560: نفس معادلة economy.repairCost — ضرر × ٢٠٠، رقم واحد في اللوحة والتوست
    const repairCost = parts >= 1 ? 0 : Math.round(damage * 200);
    const repairShort = !repairLocked && repairCost > money();
    const ups = UPGRADES.map((u) => {
      const l = s.upgrades[u.id] || 0;
      const cost = upCost(u, l);
      const lock = upLocked(u, l, lvl);
      const maxed = l >= u.max;
      return `<div class="m-up">
        <div class="ic">${u.icon || '⚙'}</div>
        <div class="tx"><b>${getLang() === 'en' ? u.en.charAt(0) + u.en.slice(1).toLowerCase() : u.ar}</b>
          <div class="lvlrow"><div class="bar"><i style="width:${Math.round((l / u.max) * 100)}%"></i></div><b dir="ltr" style="unicode-bidi:isolate">${num(l)}/${num(u.max)}</b></div>
          ${lock ? `<div class="lock">${tr('🔒')} ${lock}</div>` : ''}
        </div>
        <b class="pr amt">${num(cost)} ${tr('ج.م')}</b>
        <div class="buy">
          <button data-up="${u.id}" ${maxed || lock || money() < cost ? 'disabled' : ''}>${maxed ? tr('أقصى ليفل') : (lock ? tr('مقفول') : money() < cost ? label('مش كفاية في المحفظة','Not enough in your wallet') : tr('طوّر'))}</button>
        </div>
      </div>`;
    }).join('');
    root.innerHTML = `<div class="meta-wrap">${bar()}
      <div class="m-hd"><button class="m-back" data-go="home">→</button><h2>${getLang() === 'en' ? label('الورشة', 'Workshop') : 'الورشة'}</h2>${hdMenu()}</div>
      <div class="m-lvl"><div class="row"><span>${tr('تطوير الورشة')}</span><span dir="ltr" style="unicode-bidi:isolate">${num(prog)}%</span></div><div class="m-prog"><i style="width:${prog}%"></i></div></div>
      <div class="m-veh">${veh}</div>${vehNote}
      ${repairLocked ? '' : `<div class="m-up m-repair"><div class="tx"><b>${repairInfo} · ${en ? 'Spare parts: ' : 'قطع غيار: '}${num(parts)}</b><div class="lock">${repairShort ? (en ? `Full repair · you have ${num(money())} EGP · need ${num(repairCost)} EGP` : `تصليح كامل · معاك ${num(money())} ج.م · محتاج ${num(repairCost)} ج.م`) : parts >= 1 ? (en ? 'Full repair · cheaper · free with 1 spare part' : 'تصليح كامل — أرخص · مجاني بقطعة غيار') : (en ? `Full repair · cheaper · ${num(repairCost)} EGP` : `تصليح كامل — أرخص · ${num(repairCost)} ج.م`)}</div><div class="lock"><button class="partbuy" data-buy-part>${en ? `Buy spare part · ${num(PART_PRICE)} EGP` : `اشتري قطعة غيار · ${num(PART_PRICE)} ج.م`}</button></div></div><div class="buy"><button data-workshop-repair ${repairShort ? 'disabled' : ''}>${repairShort ? (en ? 'Not enough' : 'مش كفاية') : (en ? 'Repair' : 'تصليح')}</button></div></div>`}
      ${ups}
    </div>`;
    wire();
  }

  const D = () => (opts && opts.daily ? (typeof opts.daily === 'function' ? opts.daily() : opts.daily) : null);

  function dailyScreen() {
    const d = D();
    if (!d) { home(); return; }
    const ch = d.challenge(), st = d.state();
    const tg = (d.target ? d.target() : ch.target);
    const pct = Math.min(100, Math.round((st.progress / tg) * 100));
    const ad = d.adAvailable();
    const giftTxt = ch.gift ? (ch.gift.indexOf('paint:') === 0 ? tr('دهان جديد') : ch.gift === 'nitro' ? tr('نيتروس مليان') : ch.gift === 'coins' ? tr('+200 ج.م') : ch.gift.indexOf('coupon:') === 0 ? tr('خصم') + ' ' + ch.gift.slice(7) + '% ' + tr('على عربية') : ch.gift) : '';
    root.innerHTML = `<div class="meta-wrap">${bar()}
      <div class="m-hd"><button class="m-back" data-go="home">→</button><h2>${getLang() === 'en' ? tr('تحدي اليوم') : 'تحدي اليوم'}</h2>${hdMenu()}</div>
      <div class="daily-card">
        <div class="top"><div class="tx"><b><bdi dir="${getLang() === 'en' ? 'ltr' : 'rtl'}">${d.label ? d.label() : (getLang() === 'en' ? ch.en : ch.ar)}</bdi></b>${ch.kind === 'speed' ? `<small>${speedRequirement(tg)}</small>` : ch.kind === 'driftSec' ? `<small>${driftRequirement()}</small>` : ''}</div>
          <div class="m-icon">${st.done ? '<svg viewBox="0 0 16 16" width="15" height="15"><path d="M2 8.6l4 4 8-9" fill="none" stroke="#39d98a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '<svg viewBox="0 0 16 16" width="15" height="15"><circle cx="8" cy="8" r="6" fill="none" stroke="#7ee0ff" stroke-width="1.8"/><circle cx="8" cy="8" r="2" fill="#7ee0ff"/></svg>'}</div>
        </div>
        <div class="lvlrow"><div class="bar"><i style="width:${pct}%"></i></div><b dir="ltr" style="unicode-bidi:isolate">${num(pct)}%</b></div>
        <div style="font-size:11px;color:#9fb3c6;margin-top:4px">${tr('البونص:')} <b style="color:#ffd166">${num(ch.bonus)} ${label('ج.م', 'EGP')}</b>${giftTxt ? ' · ' + tr('هدية:') + ' <b style="color:#7ee0ff">' + giftTxt + '</b>' : ''}</div>
      </div>
      <div style="font-size:11px;color:#9fb3c6;margin:6px 2px 0">${tr('التقدّم:')} <b dir="ltr" style="unicode-bidi:isolate;color:#7ee0ff">${num(st.progress)}/${num(tg)}</b> · ${tr('البونص بيتقبض أول ما تخلص الهدف.')}</div>
      <div style="font-size:11px;color:#7d8f9f;margin:6px 2px">${tr('التحدي المجاني شغال دايمًا — الإعلان زيادة مش شرط.')}</div>
      ${ad ? `<div class="daily-card">
        <div class="top"><div class="tx"><b>${tr('تحدي إضافي بإعلان')}</b><small>${tr('بونص مضاعف + الهدية')}</small></div><div class="m-icon"><svg viewBox="0 0 16 16" width="15" height="15"><rect x="1.5" y="3.5" width="13" height="9" rx="1.6" fill="none" stroke="#ffd166" stroke-width="1.6"/><path d="M6.6 6.2l3.6 1.8-3.6 1.8z" fill="#ffd166"/></svg></div></div>
        <div style="font-size:11px;color:#9fb3c6;margin:6px 0">${tr('شوف إعلان تفتح بيه تحدي تاني النهاردة ببونص ×2')}</div>
        <div class="buy"><button data-ad="1" ${!st.bonusDone ? '' : 'disabled'}>${st.bonusDone ? tr('اتفتح خلاص') : tr('شوف إعلان تفتح بيه بونص ×2')}</button></div>
      </div>
      <div style="font-size:11px;color:#7d8f9f;margin:6px 2px">${tr('التحدي المجاني شغال دايمًا — الإعلان زيادة مش شرط.')}</div>` : ''}
    </div>`;
    wire();
    const adBtn = root.querySelector('[data-ad]');
    if (adBtn && ad && !st.bonusDone) {
      adBtn.onclick = () => { const r = d.watchAd(); if (!r.ok) toast(tr('الإعلان مش متاح دلوقتي')); };
    }
  }

  function challengeList() {
    const active = D()?.challenge()?.id;
    // كل تحدي معاه زرار «العب» — قبل كده الشاشة دي كانت بتعرض القواعد بس
    // واللاعب ميعرفش إن أي تحدي منهم بيتلعب من Time Trials.
    const rows = CHALLENGES.map((c, i) => `<li class="m-up"><bdi dir="ltr" style="unicode-bidi:isolate">${num(i+1)}.</bdi> <bdi dir="${label('rtl','ltr')}" style="unicode-bidi:isolate">${label(c.ar,c.en)}</bdi>
      ${c.kind === 'speed' ? `<small>${speedRequirement(c.target)}</small>` : c.kind === 'driftSec' ? `<small>${driftRequirement()}</small>` : ''}
      ${c.id === active ? `<span class="m-soon">${label('تحدي اليوم','Today')}</span>` : ''}</li>`).join('');
    // التحديات اللي بتتلعب فعلًا (٦) — نفس اللي في Time Trials، بنفس الـid اللي chals.start بياخده.
    // الـ٣٠ اللي تحت تعريفات أهداف اليوم مش تحدي بيتلعب، فمكانهاش زرار «العب».
    /* b390: الشاشة دي كان فيها زرار «العب» وبس — مفيش ميداليات ولا أفضل زمن، فمينا يقبض
       دهب ويرجع يلاقي الكارت زي ما هو. بقت بتقرا نفس الحالة من موديول التحديات. */
    /* b718 (مينا): #١٠ كان مبني ومفيش مدخل ليه في الواجهة. بقى أول صف في «كل التحديات». */
    const rushRow = `<li class="m-up m-playable" id="rushRow"><bdi dir="${label('rtl','ltr')}">⏱ ${label('سباق البوابات','Checkpoint Rush')}</bdi>
      <small>${label('عدّاد ١٧ ث لكل بوابة — لو الوقت خلص، السباق خلص','17s per gate — run out of time and the race ends')}</small>
      <small style="display:block;margin-top:4px;font-size:11px">${label('٨ بوابات · من غير خصوم · تحدي زمني','8 gates · no rivals · against the clock')}</small>
      <button class="m-play" type="button" id="rushPlay">${label('العب','Play')}</button></li>`;
    const playRows = PLAYABLE.map((c) => {
      const st = medalStateOf(c.id) || { medals: {}, best: null };
      const en2 = getLang() === 'en';
      const mn = en2 ? { bronze: 'Bronze', silver: 'Silver', gold: 'Gold' } : { bronze: 'برونز', silver: 'فضة', gold: 'ذهب' };
      const chips = ['bronze', 'silver', 'gold'].map((tier) => {
        const got = !!st.medals[tier];
        const col = got ? (tier === 'gold' ? '#f5c542' : tier === 'silver' ? '#cfd8e3' : '#c98a4b') : '#3a4653';
        return `<span style="color:${col};font-weight:800">${got ? '●' : '○'} ${mn[tier]}</span>`;
      }).join(' ');
      const best = st.best == null ? (en2 ? 'no record' : '—') : (st.kind === 'trial' ? st.best.toFixed(1) + (en2 ? 's' : ' ث') : st.best + (en2 ? ' pts' : ' سكور'));
      return `<li class="m-up m-playable"><bdi dir="${label('rtl','ltr')}">${c.icon} ${label(c.name, tr(c.name))}</bdi>
      <small>${label(c.desc, tr(c.desc))}</small>
      <small style="display:block;margin-top:4px;font-size:11px">${chips} · ${en2 ? 'best result' : 'أفضل نتيجة'}: <b>${best}</b></small>
      <button class="m-play" type="button" data-play="${c.id}">${label('العب','Play')}</button></li>`;
    }).join('');
    root.innerHTML = `<div class="meta-wrap">${bar()}<div class="m-hd"><button class="m-back" data-go="home">→</button><h2>${label('كل التحديات','All challenges')}</h2>${hdMenu()}</div>
      <p>${label('التحديات اللي بتتلعب دلوقتي — دوس «العب» على أي واحد. تحتهم قائمة الـ30 هدف، والمكافأة لتحدي اليوم بس.','Playable right now — hit Play on any of them. Below is the list of the 30 challenge goals; only the daily challenge earns a reward.')}</p>
      <button class="m-btn" data-go="daily">${label('افتح تحدي اليوم','Open today’s challenge')}</button>
      <ol class="m-challenge-list m-play-list">${rushRow}${playRows}</ol>
      <ol class="m-challenge-list">${rows}</ol></div>`;
    wire();
    /* b718: الزرار بيتربط هنا لأن wire() بتاعة البيت مش شاشة التحديات */
    try {
      const rb = root.querySelector('#rushPlay');
      const rc2 = opts && opts.race ? opts.race() : null;
      if (rb && rc2 && rc2.startRush) rb.onclick = () => { try { close(); rc2.startRush(1); } catch (e) {} };
    } catch (e) {}
  }

  function confirmPurchase(trigger, item, cost, commit) {
    const en = getLang() === 'en';
    const balance = money();
    if (!(cost > 0) || balance < cost) return toast(tr('مش كفاية في المحفظة'));
    if (root.querySelector('.m-confirm')) return;
    const amt = n => num(n) + (en ? ' EGP' : ' ج.م');
    const d = document.createElement('dialog');
    d.className = 'm-confirm';
    d.setAttribute('aria-labelledby', 'm-confirm-title');
    d.innerHTML = `<h2 id="m-confirm-title">${en ? 'Confirm purchase' : 'تأكيد الشراء'}</h2>
      <div class="item"></div>
      <dl><dt>${en ? 'Price' : 'السعر'}</dt><dd dir="ltr">${amt(cost)}</dd>
      <dt>${en ? 'Wallet after purchase' : 'المحفظة بعد الشراء'}</dt><dd dir="ltr">${amt(balance - cost)}</dd></dl>
      <div class="actions"><button autofocus type="button" data-cancel>${en ? 'Cancel' : 'إلغاء'}</button>
      <button type="button" data-confirm>${en ? 'Confirm purchase' : 'أكد الشراء'}</button></div>`;
    d.querySelector('.item').textContent = item;
    d.querySelector('[data-cancel]').onclick = () => d.close();
    d.querySelector('[data-confirm]').onclick = () => {
      if (!d.open) return;
      d.close();
      if (money() !== balance) { toast(en ? 'Balance changed. Review the purchase again.' : 'الرصيد اتغيّر. راجع الشراء تاني.'); return; }
      commit(cost);
    };
    d.addEventListener('close', () => { d.remove(); if (trigger.isConnected) trigger.focus(); }, { once: true });
    d.addEventListener('cancel', event => event.stopPropagation());
    d.addEventListener('keydown', event => { if (event.key === 'Escape') event.stopPropagation(); });
    root.appendChild(d);
    d.showModal();
  }

  function wire() {
    const repair = root.querySelector('[data-workshop-repair]');
    if (repair) repair.onclick = () => {
      const en = getLang() === 'en';
      // كل مسار (نجاح أو فشل) لازم يقول للاعب حصل إيه — قبل كده الضغط كان بيرجع ساكت
      const dmg = opts?.damage?.() || 0;
      if (dmg <= 0) return toast(en ? 'No damage · nothing to repair' : 'العربية سليمة · مفيش حاجة محتاجة تصليح');
      if (gems() >= 1) {
        if (!opts?.workshopRepair?.()) return toast(en ? "Couldn't repair the car · try again" : 'مش قادر أصلّح العربية دلوقتي · جرّب تاني');
        addGems(-1);
        workshop();
        return toast(en ? 'Repaired · used 1 spare part' : 'اتصلحت بقطعة غيار');
      }
      // مفيش قطعة: التصليح بالفلوس — نسبة الضرر × ٢ ج.م
      const cost = Math.round(dmg * 200);
      const bal = money();
      if (bal < cost) return toast(en ? `Need ${num(cost - bal)} more EGP for the repair` : `محتاج ${num(cost - bal)} ج.م كمان للتصليح`);
      if (!jobs?.spend?.(cost)) return toast(en ? 'Not enough in your wallet for the repair' : 'مش كفاية في المحفظة للتصليح');
      if (!opts?.workshopRepair?.()) { jobs?.addMoney?.(cost); return toast(en ? "Couldn't repair the car · nothing was charged" : 'مش قادر أصلّح العربية · مفيش حاجة اتخصمت'); }
      workshop();
      toast(en ? `Repaired · ${num(cost)} EGP charged` : `اتصلحت — خصم ${num(cost)} ج.م`);
    };
    const buyPart = root.querySelector('[data-buy-part]');
    if (buyPart) buyPart.onclick = () => {
      const en = getLang() === 'en';
      const bal = money();
      if (bal < PART_PRICE) return toast(en ? `Need ${num(PART_PRICE - bal)} more EGP for a spare part` : `محتاج ${num(PART_PRICE - bal)} ج.م كمان لقطعة غيار`);
      if (!jobs?.spend?.(PART_PRICE)) return toast(en ? 'Not enough in your wallet for a spare part' : 'مش كفاية في المحفظة لقطعة غيار');
      addGems(1);
      workshop();
      toast(en ? `Bought 1 spare part · ${num(PART_PRICE)} EGP charged` : `اشتريت قطعة غيار — خصم ${num(PART_PRICE)} ج.م`);
    };
    root.querySelectorAll('[data-play]').forEach((b) => {
      b.onclick = () => {
        const id = b.getAttribute('data-play');
        close();
        if (opts && opts.onPlayChallenge) opts.onPlayChallenge(id);
      };
    });
    root.querySelectorAll('[data-go]').forEach((b) => {
      b.onclick = () => {
        const g = b.getAttribute('data-go');
        if (g === 'close') return close();
        if (g === 'menu') return mainMenu();
        if (g === 'home') { screen = 'home'; return home(); }
        if (g === 'showroom') { screen = g; return showroom(); }
        if (g === 'workshop') { screen = g; return workshop(); }
        if (g === 'daily') { screen = g; return dailyScreen(); }
        if (g === 'challenges') { screen = g; return challengeList(); }
      };
    });
    root.querySelectorAll('[data-try]').forEach((b) => {
      b.onclick = () => { const c = carById(b.getAttribute('data-try')); toast(tr('مش كفاية في المحفظة') + ' · ' + needMore(c)); };
    });
    root.querySelectorAll('[data-buy]').forEach((b) => {
      b.onclick = () => {
        const id = b.getAttribute('data-buy');
        const c = carById(id);
        confirmPurchase(b, getLang() === 'en' ? c.en : c.ar, carPrice(c), cost => {
          const s = state();
          if (s.owned[id] || carPrice(c) !== cost) { showroom(); return; }
          if (!jobs?.spend?.(cost)) return toast(tr('مش كفاية في المحفظة'));
          try { localStorage.removeItem('ct4.coupon.v1'); } catch (e) {}
          s.owned[id] = 1; s.car = id; save(s);
          addGems(1);
          applyEffects();
          toast(`${tr('تم الشراء')} · ${num(cost)} ${tr('ج.م')}`);
          showroom();
        });
      };
    });
    root.querySelectorAll('[data-drive]').forEach((b) => {
      b.onclick = () => {
        const id = b.getAttribute('data-drive');
        const s = state(); s.car = id; save(s);
        applyEffects();
        toast(tr('العربية اللي بتنزل بيها اتغيّرت'));
        showroom();
      };
    });
    root.querySelectorAll('[data-up]').forEach((b) => {
      b.onclick = () => {
        const id = b.getAttribute('data-up');
        const u = UPGRADES.find((x) => x.id === id);
        const s = state();
        const l = s.upgrades[id] || 0;
        if (l >= u.max) return;
        const lock = upLocked(u, l, levelOf(trips()));
        if (lock) return toast(lock);
        confirmPurchase(b, `${getLang() === 'en' ? u.en : u.ar} · ${l + 1}`, upCost(u, l), cost => {
          const next = state();
          if ((next.upgrades[id] || 0) !== l) { workshop(); return; }
          if (!jobs?.spend?.(cost)) return toast(tr('مش كفاية في المحفظة'));
          next.upgrades[id] = l + 1; save(next);
          applyEffects();
          toast(`${tr(u.ar)} · ${l + 1}`);
          workshop();
        });
      };
    });
    root.querySelectorAll('[data-veh]').forEach((b) => {
      b.onclick = () => {
        const id = b.getAttribute('data-veh');
        const v = VEHICLES.find((x) => x.id === id);
        const s = state();
        if (s.vehicle === id) return;
        const select = cost => {
          const next = state();
          if (cost && next.vehOwned[id]) { workshop(); return; }
          if (cost && !jobs?.spend?.(cost)) return toast(tr('مش كفاية في المحفظة'));
          if (cost) next.vehOwned[id] = 1;
          next.vehicle = id; save(next);
          applyEffects();
          toast(`${tr('المركبة:')} ${getLang() === 'en' ? v.en : v.ar}`);
          workshop();
        };
        if (v.price && !s.vehOwned?.[id]) confirmPurchase(b, getLang() === 'en' ? v.en : v.ar, v.price, select);
        else select(0);
      };
    });
  }

  function applyEffects() {
    const e = metaEffects();
    // النيترو بياخد مضاعفه من هنا (turbo.js بيقراه في كل إطار)
    try { taxi.nitroMul = e.nitroMul; } catch (err) {}
    if (taxi && taxi.setTuning) taxi.setTuning({ power: e.power, speed: e.speed, grip: e.grip });
    try { if (jobs && jobs.setFareMul) jobs.setFareMul(e.fareMul); } catch (err) {}
    try { window.__ct4Fx = e; } catch (err) {}
    /* b364: اللاعب بيدفع ١٥٠٠+ ج.م على عربية، الأداء بيتغيّر فعلًا والشكل لأ — كان بيفضل
       سايق نفس التاكسي الأبيض. اللون موجود في CLASSIC_CARS، ودهان الجايزة من تحدي اليوم
       (ct4.gift.paint.v1) ليه الأولوية لو موجود. الموديل المختلف شغل أكبر — لسه مؤجل. */
    try {
      let giftPaint = null;
      try { giftPaint = JSON.parse(localStorage.getItem('ct4.gift.paint.v1') || 'null'); } catch (e2) {}
      const paint = giftPaint || (CLASSIC_CARS.find((x) => x.id === e.car) || carById('lada')).color;
      if (taxi && taxi.setPaint && paint) taxi.setPaint(paint);
    } catch (err) {}
    if (opts && opts.onEffects) opts.onEffects(e);
  }

  document.addEventListener('ct4:lang', () => {
    if (!root.classList.contains('on') || root.querySelector('.m-confirm[open]')) return;
    if (screen === 'showroom') showroom();
    else if (screen === 'workshop') workshop();
    else if (screen === 'daily') dailyScreen();
    else if (screen === 'challenges') challengeList();
    else home();
  });

  function open(which) {
    scrollKey = which || 'home';   /* b467: كل شاشة ليها موضعها المحفوظ */
    // لو العربية متضررة، الجراج بيفتح على الورشة (مكان زرار التصليح) مش على المعرض
    if (!which && (opts?.damage?.() || 0) > 0) which = 'workshop';
    opts?.onOpen?.();
    root.classList.add('on');
    screen = which || 'home';
    if (screen === 'showroom') showroom();
    else if (screen === 'workshop') workshop();
    else if (screen === 'daily') dailyScreen();
    else if (screen === 'challenges') challengeList();
    else home();
    applyEffects();
  }
  function close() { root.classList.remove('on'); if (opts && opts.onClose) opts.onClose(); }

  // الشاشة كانت بتفضل على حالة قديمة — اللاعب يشوف «فلوسك مش كافية» وهو معاه فلوس
  let lastSig = '';
  const uiSig = () => [money(), gems(), Math.round((opts?.damage?.() || 0) * 100), (state().level || 0)].join('|');
  setInterval(() => {
    try {
      if (!root.classList.contains('on')) return;
      if (root.querySelector('.m-confirm[open]')) return;
      const sg = uiSig();
      if (sg === lastSig) return;
      lastSig = sg;
      if (screen === 'showroom') showroom(); else if (screen === 'workshop') workshop();
      else if (screen === 'daily') dailyScreen(); else if (screen === 'challenges') challengeList(); else home();
    } catch (e) {}
  }, 500);

  // التطبيقات لازم تتظبط من أول اللعبة مش أول ما اللاعب يفتح شاشة —
  // من غير كده مضاعف أجرة المركبة بيفضل ١ لحد أول زيارة للورشة.
  try { applyEffects(); } catch (e) {}
  return { open, close, home, showroom, workshop, daily: dailyScreen, applyEffects, state, metaEffects, UPGRADES, VEHICLES, progress: () => workshopProgress(state()), name: () => (root.classList.contains('on') ? screen : null) };
}
