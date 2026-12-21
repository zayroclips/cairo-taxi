/* b593 (المالك): مدخل باندل اللوبي — نواة صغيرة (لوبي + شاشات + i18n + حفظ + ميتا) من
   غير Babylon خالص (~23 كيلو مضغوط). بيتحمّل الأول، والمدينة (bundle.<tag>.js) بتتحمّل
   بعد ما اللاعب يدوس «ابدأ». ?split=1 في اللودر هو اللي بيشغّل المسار ده.
   ملاحظة: كل حاجة هنا بتتنفّذ على نفس الصفحة، والمدينة بتلاقي window.__ct4Mode جاهز
   فبتدخل الوضع المطلوب على طول بدل ما تفتح لوبي تاني. */
import { createLobby } from './lobby.js';
import { createScreens } from './screens.js';
import { getLang, setLang, t } from './i18n.js';
import { saveKey } from './qa-mode.js';

const QP = new URLSearchParams(location.search);
const QA = QP.get('qa') === '1';

let lobbyRef = null;
function startCity(mode) {
  window.__ct4Mode = mode || 'play';
  window.__ct4FromMenu = true;
  const el = document.getElementById('boot');
  if (el) { el.style.display = 'flex'; el.style.zIndex = '999'; }
  const bar = document.getElementById('bar'), msg = document.getElementById('bmsg');
  if (bar) bar.style.width = '8%';
  if (msg) msg.textContent = t('بنحمّل المدينة…');
  const tag = (document.documentElement.getAttribute('data-build') || '').trim();
  /* b1196 (الإدارة): الحقن ده كان **من غير onerror ومن غير مهلة** — لو سكربت المدينة
     فشل (شبكة/CDN/تاج فاضى) مفيش أى حاجة بتحصل: اللوبي مقفول، الشاشة على
     «بنحمّل المدينة…»، وزرار «ادخل المدينة» مش موجود — اللاعب بيقفل اللعبة.
     بقى: ٣ محاولات، وبعدها رسالة + **اللوبي يرجع**. */
  const fail = (why) => {
    try { if (window.__ct4 || window.__ct4Ready) return; } catch (e) {}
    try { window.__ct4CityFail = why; } catch (e) {}
    try { if (msg) msg.textContent = t('التحميل فشل — جرّب تاني'); } catch (e) {}
    try { if (el) el.style.display = 'none'; } catch (e) {}
    try { if (lobbyRef) lobbyRef.open(); } catch (e) {}
  };
  if (!tag) { fail('no-build-tag'); return; }
  let n = 0;
  const attach = () => {
    const s = document.createElement('script');
    s.src = 'bundle.' + tag + (QA ? '.qa' : '') + '.js';
    try { window.__ct4CitySrc = s.src; } catch (e) {}
    s.async = false;
    s.onerror = () => {
      n++;
      if (n <= 3) { try { if (msg) msg.textContent = t('النت بطيء — بنعيد المحاولة…') + ' (' + n + '/٣)'; } catch (e) {} setTimeout(attach, [1000, 3000, 7000][n - 1] || 7000); }
      else fail('script-error');
    };
    document.body.appendChild(s);
  };
  attach();
  setTimeout(() => { try { if (!window.__ct4 && !window.__ct4Ready) fail('timeout'); } catch (e) {} }, 30000);
  /* b914: اللاعب اختار وضعه خلاص — بوابة «ابدأ» بتاعة المدينة كانت بتطلب ضغطة تانية
     وتقولّه «دوس ابدأ عشان نحمّل المدينة» بعد ما اختار. بنضغطها بدله أول ما تظهر. */
  let tries = 0;
  const gate = setInterval(() => {
    const b = document.getElementById('bootStart');
    if (b && (b.classList.contains('on') || b.offsetHeight > 2)) { b.click(); clearInterval(gate); return; }
    if (++tries > 120) clearInterval(gate);
  }, 50);
}

function boot() {
  const box = document.getElementById('lobby');
  if (!box) return;
  /* b914: أزرار الإعدادات/التحكم/عن اللعبة في اللوبي كانت ميتة على المسار الخفيف
     (onScreen فاضي). بقت بترندر شاشاتها زي مسار المدينة، وأي خطأ فيها ميقفلش اللوبي. */
  let screens = null;
  try {
    screens = createScreens({
      build: () => (document.documentElement.getAttribute('data-build') || '').trim(),
      onPauseChange: () => {},
    });
  } catch (e) { screens = null; try { window.__ct4MenuErr = String((e && e.stack) || e).slice(0, 300); } catch (x) {} }
  try { window.__ct4Screens = screens; } catch (e) {}
  const lobby = createLobby({
    /* b914: شاشات الإعدادات/التحكم/عن اللعبة بتترندر باختيارات اللعبة نفسها، فمش
       متاحة في الباندل الخفيف. الحل: بننزّل المدينة في الخلفية ونفتح الشاشة أول ما تجهز. */
    onScreen: (name) => { try { window.__ct4PendingScreen = name; startCity('play'); } catch (e) {} },
    screenOpen: () => { try { return !!(screens && screens.isOpen()); } catch (e) { return false; } },
    onMode: (m) => { startCity(m); },
  });
  if (lobby) { lobbyRef = lobby; lobby.open(); }
  const el = document.getElementById('boot');
  if (el) el.style.display = 'none';
  window.__ct4MenuReady = true;
  try { window.ct4BootPhase && window.ct4BootPhase('menu-ready'); } catch (e) {}
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
