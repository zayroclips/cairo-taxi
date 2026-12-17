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

function startCity(mode) {
  window.__ct4Mode = mode || 'play';
  window.__ct4FromMenu = true;
  const el = document.getElementById('boot');
  if (el) { el.style.display = 'flex'; el.style.zIndex = '999'; }
  const bar = document.getElementById('bar'), msg = document.getElementById('bmsg');
  if (bar) bar.style.width = '8%';
  if (msg) msg.textContent = t('بنحمّل المدينة…');
  const tag = (document.documentElement.getAttribute('data-build') || '').trim();
  const s = document.createElement('script');
  s.src = 'bundle.' + tag + (QA ? '.qa' : '') + '.js';
  s.async = false;
  document.body.appendChild(s);
}

function boot() {
  const box = document.getElementById('lobby');
  if (!box) return;
  const screens = createScreens ? null : null;
  const lobby = createLobby({
    onScreen: () => {},
    screenOpen: () => false,
    onMode: (m) => { startCity(m); },
  });
  if (lobby) lobby.open();
  const el = document.getElementById('boot');
  if (el) el.style.display = 'none';
  window.__ct4MenuReady = true;
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
