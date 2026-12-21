import { palmCameraIndex } from './camera-palms.js';
// CAIRO TAXI 4.0 — النموذج التقني: المحرك والكاميرا والمشهد
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { CascadedShadowGenerator } from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator';
import { Ray } from '@babylonjs/core/Culling/ray';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { CubeTexture } from '@babylonjs/core/Materials/Textures/cubeTexture';
import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Camera } from '@babylonjs/core/Cameras/camera';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
/* b440 (أداء/حجم): الظلال والجلو اتشالوا — على الموبايل الـpreset بيقفلهم أصلاً
   (shadow:0, glow:false) فالملفين كانوا بيتحمّلوا ومش بيشتغلوا. ١١٤ كيلو خام أوفر. */
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import { createPerfProbe } from './perf.js';

import '@babylonjs/core/Rendering/depthRendererSceneComponent';
import '@babylonjs/core/Materials/Textures/Loaders/envTextureLoader';
import { makeWeather } from './weather.js';

import * as RAPIER from '@dimforge/rapier3d';
import { initRapierWasm } from './rapier-wasm.js';

import { PRESETS, loadQuality, saveQuality, isPhone } from './quality.js';
import { buildCity, SQUARE, updateCityLOD } from './city.js';
import { Taxi } from './taxi.js';
import { Pedestrians, makeLoop } from './peds.js';
import { initInput, readInput, input, autoGasState, getControlsScheme, setControlsScheme } from './input.js';
import { startI18n, isEn, t, setLang } from './i18n.js';
import { skyTex, blobShadowMaterial } from './tex.js';
import { createHUD } from './hud.js';
import { createJobs } from './jobs.js';
import { createStory } from './story.js';
import { createGarage } from './garage.js';
import { createRace } from './race.js';
import { buildTrackFromStreets, projectOnTrack } from './race/track.js';
import { buildTrackMeshes } from './race/meshes.js';
import { createAudio } from './audio.js';
import { createRadio } from './radio.js';   // b342: مدخل راديو الملفات (مفيش ملفات في الـbuild)
import { createTraffic } from './traffic.js';
import { loadGLB } from './glb-cache.js';
import { modelUrl } from './character-asset.js';
import { STREETS, AREA } from './city.js';
import { createChallenges } from './challenges.js';
import { createScreens } from './screens.js';
import { initCg, cgLoadingStop, cgGameplayStart, cgGameplayStop } from './cg-bridge.js';
import { setPaused as clockSetPaused } from './clock.js';
import { installSaveBridge, migrateLocalToCloud } from './save.js';   // b389: الحفظ على SDK.data
import { createLobby } from './lobby.js';
import { createEconomy } from './economy.js';
import { initQA } from './qa.js';
import { QA_MODE as QA_REQUESTED } from './qa-mode.js';

// رقم البيلد: مكان واحد بيتغيّر كل بيلد (وبيتحط في عنوان التاب)
const BUILD = 'b1241';
/* b1002: سجل الأخطاء اللي الشريط الودّي بيبلعها — __ct4.errors() بيرجّعه. */
const ERRLOG = [];
/* b834 (المالك): رقم النسخة يبان في الكونسول مع كل تحميل — اللي بيختبر يعرف هو على أنهي build
   من غير ما يفحص version.json (اللي وقع في فخ كاش الـedge مرتين). */
try { console.info('[cairo-taxi] build ' + BUILD); } catch (e) {}
import { createRescue } from './rescue.js';
import { roadRoute, nextWaypoint, routeLength } from './route.js';   // b1127: مسار على الشوارع
import { installTestMode } from './testmode.js';
import { createTurbo } from './turbo.js';
import { createMinimap } from './minimap.js';
import { createPois } from './pois.js';
import { createMidan } from './midan.js';
import { startThumbs } from './showroom.js';
import { createMeta } from './meta.js';
import { createChallenges as createDaily } from './daily.js';

const canvas = document.getElementById('game');
const bootEl = document.getElementById('boot');
const barEl = document.getElementById('bar');
const bmsgEl = document.getElementById('bmsg');
const errEl = document.getElementById('err');
const colliderNames = new Map();
const tpLog = [];
const velLog = [];
const stallFast = [];
let stallFastT = 0;
/* b598: سجل الوقفات (٤ ثواني+ والبنزين مضغوط) — لازم على مستوى الموديول عشان الهوك يقراه */
/* b609: بيقصّ مستطيل (AABB) على ممرات الشوارع + هامش ٠.٦ م. بيرجع null لو مفيش حاجة تفضل. */
function clipToStreets(x0, x1, z0, z1) {
  for (const st of STREETS) {
    const half = st.w / 2 + 0.6;
    const a = st.c - half, c2 = st.c + half;
    if (st.axis === 'z') {
      if (x1 > a && x0 < c2) { if (Math.abs(x0 - a) <= Math.abs(c2 - x1)) x1 = Math.min(x1, a); else x0 = Math.max(x0, c2); }
    } else {
      if (z1 > a && z0 < c2) { if (Math.abs(z0 - a) <= Math.abs(c2 - z1)) z1 = Math.min(z1, a); else z0 = Math.max(z0, c2); }
    }
  }
  if (x1 - x0 < 0.6 || z1 - z0 < 0.6) return null;
  return [x0, x1, z0, z1];
}
const stallLog = [];
let stallT = 0, stallRec = null, stallPeak = 0;
  /* b606: قد إيه المكان فاضي من الكوليدرات — بيرجع عدد الكوليدرات اللي حوافها جوّه ١.٤ م
   من النقطة (من غير الأرض والـsensors). بيستخدمه الإنقاذ عشان يختار أنضف نقطة. */
/* b896 (الإدارة): مسافة النقطة لأقرب **وش** كولايدر (AABB) — ٠ لو جوّاه.
   بنجمع العوائق مرة واحدة في مصفوفة عشان المسار (٢٠٠ نقطة × ٣ مرات) يبقى سريع. */
const obstacleBoxes = [];
const kerbBoxes = [];
function collectObstacleBoxes() {
  obstacleBoxes.length = 0;
  try {
    world.forEachCollider((c) => {
      try {
        if (c.handle === groundColliderHandle) return;
        const sh = c.shape; if (!sh || !sh.halfExtents) return;
        const he = sh.halfExtents;
        if (!(he.x > 0) || he.x > 250 || he.z > 250) return;
        const t = c.translation();
        if (t.y - he.y > 2.5) return;
        const nm = colliderNames.get(c.handle) || '';
        if (/^kerb/i.test(nm) || (c.isSensor && c.isSensor())) { kerbBoxes.push({ x: t.x, z: t.z, hx: he.x, hz: he.z }); return; }
        obstacleBoxes.push({ x: t.x, z: t.z, hx: he.x, hz: he.z });
      } catch (e) {}
    });
  } catch (e) {}
  return obstacleBoxes.length;
}
function boxDist(boxes, x, z) {
  let best = Infinity;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const dx = Math.max(0, Math.abs(x - b.x) - b.hx);
    const dz = Math.max(0, Math.abs(z - b.z) - b.hz);
    const d = dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
    if (d < best) best = d;
  }
  return best === Infinity ? 99 : best;
}
function kerbDist(x, z) { return boxDist(kerbBoxes, x, z); }
function obstacleDist(x, z) {
  let best = Infinity;
  for (let i = 0; i < obstacleBoxes.length; i++) {
    const b = obstacleBoxes[i];
    const dx = Math.max(0, Math.abs(x - b.x) - b.hx);
    const dz = Math.max(0, Math.abs(z - b.z) - b.hz);
    const d = dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
    if (d < best) best = d;
  }
  return best === Infinity ? 99 : best;
}
function clearanceAt(x, z) {
  let n = 0;
  try {
    world.forEachCollider((c) => {
      try {
        if (c.isSensor && c.isSensor()) return;
        if (c.handle === groundColliderHandle) return;
        const t = c.translation();
        if (Math.abs(t.y) > 3) return;
        let hx = null, hz = null;
        const sh = c.shape;
        if (sh && sh.halfExtents) { hx = sh.halfExtents.x; hz = sh.halfExtents.z; }
        if (hx == null || hx > 60) return;   // الأرض والجدران الكبيرة مش عوائق للنقطة
        if (Math.abs(t.x - x) <= hx + 1.4 && Math.abs(t.z - z) <= hz + 1.4) n++;
      } catch (e) {}
    });
  } catch (e) {}
  return n;
}

const boundaryWalls = [];
const perf = { draws: 0, max: 0, triangles: 0, sdraws: 0, striangles: 0, inShadow: false };
/* b335: عشان perf() تفرّق بين المشهد الأساسي وخريطة الضل، بنعلّم الفريم وقت ما
   خريطة الضل بتترسم — الـRTT بيولّع قبل/بعد الرسم بتاعه. */
function markShadowPass() {
  try {
    const sm = shadowGen && shadowGen.getShadowMap ? shadowGen.getShadowMap() : null;
    if (!sm) return;
    if (sm.onBeforeRenderObservable) sm.onBeforeRenderObservable.add(() => { perf.inShadow = true; });
    if (sm.onAfterRenderObservable) sm.onAfterRenderObservable.add(() => { perf.inShadow = false; });
  } catch (e) {}
}

let lastErrToast = 0;
/* b1055 (الإدارة): نفس الخطأ خلال ٦٠ ثانية بيتجمّع فى عدّاد على نفس التوست
   بدل ما يطلع تانى — ومفيش سطح تانى بيعرض نفس الجملة (كان بيطلع مرتين). */
let lastErrKey = '', lastErrAt = 0, lastErrN = 0, errShownN = 0;
function fail(e) {
  console.error(e);
  /* اللعبة خلصت تحميل = اللاعب شايف المدينة. أي خطأ بعد كده مينفعش يرجّعه لشاشة التحميل
     ولا يعرضله stack (blob: و TypeError) — ده اللي كان بيحصل لما زرار التفويلة كراش. */
  /* b1002 (الإدارة): شريط «حصل خطأ بسيط» كان بيبلع الخطأ — اللاعب شايف إن فيه مشكلة
     ومفيش حد عارف هي إيه. بقى فيه سجل آخر ١٠ أخطاء (النوع + الرسالة + أول سطر ستاك +
     الوقت) يتقري بـ__ct4.errors()، والرسالة الودّية تفضل زي ما هي. */
  try { ERRLOG.push({ t: Math.round(performance.now()), kind: String((e && e.name) || 'Error'), msg: String((e && e.message) || e).slice(0, 200), stack: String((e && e.stack) || '').split('\n').slice(0, 3).join(' | ').slice(0, 400) }); if (ERRLOG.length > 10) ERRLOG.shift(); } catch (x) {}
  const inBoot = !!(bootEl && bootEl.style.display !== 'none');
  if (!inBoot) {
    const now = Date.now();
    const plain = isEn() ? 'Something went wrong — the game keeps going' : 'حصل خطأ بسيط — اللعبة مكمّلة';
    const key = String((e && e.name) || 'Error') + '|' + String((e && e.message) || e).slice(0, 120);
    // نفس الخطأ تانى خلال دقيقة: عدّاد على التوست الظاهر، مفيش توست جديد
    if (key === lastErrKey && now - lastErrAt < 60000) {
      lastErrAt = now;
      lastErrN++;
      try {
        const t = document.getElementById('ct4toast');
        if (t && String(t.textContent || '').indexOf(plain) === 0) t.textContent = plain + ' (×' + lastErrN + ')';
      } catch (x) {}
      try { window.__ct4errN = lastErrN; } catch (x) {}
      return;
    }
    lastErrKey = key; lastErrAt = now; lastErrN = 1;
    if (now - lastErrToast > 5000) {
      lastErrToast = now;
      errShownN++;
      try { window.__ct4errShown = errShownN; } catch (x) {}
      try {
        if (hud && hud.toast) hud.toast(plain, 3500, 'warn');
      } catch (x) {}
    }
    return;
  }
  const message = e && e.bootMessage;
  if (!message) {
    errEl.style.display = 'block';
    errEl.textContent = 'ERROR: ' + (e && e.stack ? e.stack : e);
  }
  // شاشة التحميل لازم تفضل فيها طريقة للخروج: زرار إعادة التحميل
  try { if (window.ct4BootFail) window.ct4BootFail(message); } catch (x) {}
}
addEventListener('error', (ev) => fail(ev.error || ev.message));
addEventListener('unhandledrejection', (ev) => fail(ev.reason));
// شريط التحميل بالنسبة المئوية: الرقم ظاهر جنب اسم المرحلة، مش بس شريط بيتحرك
const progress = (p, msg) => {
  /* b575 (مينا): الشريط مش بيرجع لورا أبدًا. التحميل خد أول ٢٥٪، بوابة «ابدأ» ٣٠٪،
     ومراحل التجهيز بتكمل ٣٠→٩٩، والجاهز ١٠٠. */
  const pct = p >= 1 ? 100 : Math.round(30 + Math.max(0, Math.min(1, p)) * 69);
  const cur = parseFloat(barEl.style.width) || 0;
  barEl.style.width = Math.max(cur, pct) + '%';
  if (msg) bmsgEl.textContent = msg;
};
// التحميل على مراحل: كل مرحلة بتسيب فريم للرسم، فالشريط بيتحرك والصفحة مش بتبان معلّقة
const nextPaint = () => new Promise((r) => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(go); setTimeout(go, 80); });

/* b576 (مينا): كان فيه وقف 7.5 ث على نفس الرقم والنص من غير أي حركة، فاللاعب يفتكرها
   تعليق. عدّاد صغير بيحدّث النص كل ~ثانية بالثواني اللي فاتت، من غير ما يلمس الشريط
   (الشريط بيقيس اللي اتحمّل فعلًا). */
let bootTicker = 0, bootTickerMsg = '', bootTickerT0 = 0;
function startBootTicker(msg) {
  stopBootTicker();
  bootTickerMsg = msg || '';
  bootTickerT0 = performance.now();
  bootTicker = setInterval(() => {
    try {
      const el = document.getElementById('bmsg');
      if (!el) return;
      const s = Math.round((performance.now() - bootTickerT0) / 1000);
      el.textContent = bootTickerMsg + ' ' + (s > 0 ? '(' + s + ' ث)' : '');
      /* b582 (مينا): 3.7 ث صفر حركة في الشريط بعد «ابدأ». بقى بيزحف شوية كل تكة
         (أقصى ٩٦٪) لحد ما المرحلة اللي بعدها تحدده — حركة مستمرة ومش بيعدي ١٠٠
         غير لما اللعبة تبقى جاهزة فعلًا. */
      try {
        const b = document.getElementById('bar');
        if (b) {
          const cur = parseFloat(b.style.width) || 0;
          if (cur < 96) b.style.width = Math.min(96, cur + 0.6) + '%';
        }
      } catch (e) {}
    } catch (e) {}
  }, 900);
}
function stopBootTicker() { if (bootTicker) { clearInterval(bootTicker); bootTicker = 0; } }async function stage(p, msg) { window.ct4BootPhase?.(p === 0.12 ? 'wasm' : 'initializing', { progress:p, message:t(msg) }); progress(p, t(msg)); startBootTicker(t(msg)); await nextPaint(); }   // نصوص المراحل مفاتيح قاموس — كانت عربي في وضع en
const withTimeout = (pr, ms, what) => Promise.race([pr, new Promise((_, rej) => setTimeout(() => rej(new Error(what + ' timed out after ' + ms + 'ms')), ms))]);

const TOD = {
  morning: { sun: '#ffefd0', sunI: 3.3, sky: { top: '#3170b6', mid: '#aecadb', bot: '#e6d7bb', sun: '#fff6dc', sunU: 0.42, sunV: 0.68 }, fog: '#d6cdb8', fogD: 0.0016, amb: 0.55, exposure: 1.0, sunDir: new Vector3(-0.62, -0.57, -0.54), glow: 0.35, envI: 0.9, sign: 0.82 },
  noon: { sun: '#ffedc4', sunI: 4.0, sky: { top: '#3170b8', mid: '#b3c6d4', bot: '#f0dcb4', sun: '#fff4d8', sunU: 0.5, sunV: 0.12 }, fog: '#dcc9a6', fogD: 0.0016, amb: 0.7, exposure: 0.95, sunDir: new Vector3(0.25, -0.82, -0.52), glow: 0.15, envI: 0.9, sign: 0.72 },
  sunset: { sun: '#ff9a52', sunI: 3.4, sky: { top: '#28407a', mid: '#cd7c4c', bot: '#f4b470', sun: '#ffd08a', sunU: 0.86, sunV: 0.74 }, fog: '#cf9463', fogD: 0.00165, amb: 0.35, exposure: 1.12, sunDir: new Vector3(0.72, -0.42, -0.55), glow: 0.7, envI: 0.9, sign: 0.92 },
  dusk: { sun: '#7f8fd8', sunI: 0.9, sky: { top: '#141a3c', mid: '#3b3468', bot: '#7a4a5e', sun: '#c98a6a', sunU: 0.15, sunV: 0.8 }, fog: '#2b2a45', fogD: 0.0021, amb: 0.22, exposure: 1.22, sunDir: new Vector3(0.45, -0.42, 0.6), glow: 0.85, envI: 0.45, sign: 0.95 },
  night: { sun: '#9fb4ff', sunI: 0.55, sky: { top: '#050a18', mid: '#0d1730', bot: '#1c2438', sun: '#cfd8ff', sunU: 0.3, sunV: 0.2 }, fog: '#0b1300', fogD: 0.0024, amb: 0.12, exposure: 1.35, sunDir: new Vector3(-0.3, -0.8, -0.5), glow: 1.0, envI: 0.25, sign: 1.0 }
};

let engine, scene, taxi, peds, city, hud, jobs, story, garage, race, audio, radio, traffic, chals, screens, eco, rescue, turbo, map, lobby, meta, shadowGen, pipeline, glowLayer, sun, ambLight, skyDome, envTex, cam;
let daily, dailyAcc = 0, driftAcc = 0;
let driftHud = null;
function showDrift(active) {
  if (!driftHud) return;
  const label = active ? (isEn() ? "Drifting" : "زحلقة") : "";
  if (driftHud.textContent !== label) driftHud.textContent = label;
  driftHud.hidden = !active;
}
// مساعدة الاقتراب: مفتاح واحد بيتقرأ في الحلقة وبيتظبط من __ct4.assistOn
let assistOff = false;
let qualityKey = loadQuality();
let q = PRESETS[qualityKey];
let timeKey = 'morning';
let weather = null;
let world;
let camPos = new Vector3(-8, 4.6, 74);
let camLook = new Vector3(-10, 1.5, 62);
let camMode = 0;
let shakeT = 0, rollCur = 0;   // b335: إحساس السرعة — اهتزاز وميل

/* patch b347 — باقة إحساس السرعة: تفاوت الاهتزاز بالسطح، ميل من معدل الدوران الحقيقي،
   مفتاح A/B للمقارنة (?ct4fx=0)، واحترام prefers-reduced-motion. كود كاميرا بحت. */
const CAMFX_ON = (() => { try { return new URLSearchParams(location.search).get('ct4fx') !== '0'; } catch (e) { return true; } })();
const CAMFX_CALM = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
const CAMFX_AMP = { road: 0.016, plaza: 0.024, sidewalk: 0.035, curb: 0.05 };   // متر
const CAMFX_ROLL_K = 0.0045, CAMFX_ROLL_MAX = 1.7 * Math.PI / 180, CAMFX_ROLL_SIGN = -1;
/* b699 (خطة كلود #5): نبضة FOV عند GO (+0.06 rad لـ400ms) + هابتيك الكيرب (vibrate 25 بحد 4/ث) */
let fovPulseT = 0, prevRaceState = null, lastKerbVibAt = -1e9, vibCount = 0;
/* b705: هابتيك الكيرب في دالة لوحدها عشان تتقاس (QA) من غير ما نحتاج كيرب حقيقي */
function kerbHaptic(surf, speed) {
  if (!CAMFX_ON || CAMFX_CALM || camMode !== 0) return false;
  if (surf !== 'curb') return false;
  if (Math.abs(speed || 0) <= 2) return false;
  const nowMs = performance.now();
  if (nowMs - lastKerbVibAt <= 250) return false;
  lastKerbVibAt = nowMs; vibCount++;
  try { if (navigator.vibrate) navigator.vibrate(25); } catch (e) {}
  return true;
}       // rad لكل م/ث²
const camFxState = { amp: 0, roll: 0, surface: 'road', fov: 0 };
function camFxSurface(x, z) {
  if (SQUARE && x > SQUARE.x0 && x < SQUARE.x1 && z > SQUARE.z0 && z < SQUARE.z1) return 'plaza';
  const blocks = (city && city.BLOCKS) || [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (!b || x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
    const edge = Math.min(x - b.x0, b.x1 - x, z - b.z0, b.z1 - z);
    return edge < 0.26 ? 'curb' : edge < 4 ? 'sidewalk' : 'road';
  }
  return 'road';
}
let camOverride = null;   // b314: كاميرا QA (camMode 7)
let fuelWarnShown = false;
const DBG = { x: 0, y: 1.6, z: 0, yaw: 0 };
let boundsMsgAt = 0, boundsWasOut = false;   // b933: رسالة حدود واحدة، مرة عند الخروج بس
let physAcc = 0, perchedT = 0, fpsLogN = 0, fpsLogMs = 0, stuckTipT = 0, raceIdleT = 0, raceIdleAt = 0, raceTutPending = false, edgeStuckT = 0, edgeStuckAt = 0;
let stopDiagT = 0, stopDiagLogged = false;   // b1144
let menuFrame = 0;
/* b428: MENU_DIV بيقرا الـquery وقت أول استخدام — QP بيتعرّف بعد مكان ده في الملف. */
let _menuDiv = 0;
/* b933: بوابة واحدة لرسايل حدود المدينة — رسالة كل ١٥ ثانية بالكتير، ٣ ثواني، ومفيش رسالتين
   ورا بعض من مسارين مختلفين (كانوا بيطلعوا فوق بعض ويقعدوا دقيقتين). */
function boundsMsg(txt, key) {
  const now = performance.now();
  if (now - boundsMsgAt < 15000) return;
  boundsMsgAt = now;
  try { hud.warn(key, txt, 3000, 'warn'); } catch (e) {}
}
function menuDiv() { if (!_menuDiv) { let n = 2; try { const v = QP.get('ct4menu'); if (v !== null) { const k = Math.round(Number(v)); if (isFinite(k) && k >= 1) n = k; } } catch (e) {} _menuDiv = n; } return _menuDiv; }
const FIXED = 1 / 60;

async function boot() {
  /* b945 (الأداء): كل مادة جديدة بتتخلق أثناء بناء المدينة كانت بتعلّم كل الميشات
     «متسخة» (markAllSubMeshesAsDirty) — ٣ ثواني في البروفايل. بنقفل الميكانيكا طول
     البناء ونعلّم مرة واحدة في الآخر. */
  try { scene.blockMaterialDirtyMechanism = true; } catch (e) {}
  await stage(0.05, 'تحميل الخطوط…');
  try {
    // الخطوط مش شرط للعب: لو التحميل اتعلّق منكملش نستنى (كان ممكن يقف على «جاري التحميل» للأبد)
    await withTimeout(Promise.all([document.fonts.load('700 64px Cairo'), document.fonts.load('400 32px Cairo')]).then(() => document.fonts.ready), 1800, 'fonts');
  } catch (e) { console.warn('font', e); }

  /* b1166 (الإدارة): موديلات المرور كانت بتبدأ تتحمّل عند ٧٠٪ من البوت (بعد بناء المدينة)
     فالشارع يفضل فاضى. بقت تبدأ هنا — مع بناء المدينة، والـloadGLB كاش مشترك فمفيش تحميل مكرر. */
  try {
    /* b1184 (الإدارة/مينا): موديل تاكسى اللاعب (yellow-taxi-cab-lod) ماكانش فى القائمة،
       فكان بيبدأ يتحمّل عند ٧٠٪ — واللاعب بيقعد ١٥ ثانية بيبص على ظل عربية فاضى.
       بقى **أول** طلب فى البوت، قبل مبانى المدينة. */
    try { loadGLB(scene, modelUrl('yellow-taxi-cab-lod.glb')).catch(() => {}); } catch (e) {}
    for (const f of ['fiat', 'taxi', 'lada', 'microbus', 'teal-compact-hatchback', 'motorbike', 'truck', 'bus', 'tuktuk']) {
      try { loadGLB(scene, modelUrl(f + '-lod.glb')).catch(() => {}); } catch (e) {}
    }
  } catch (e) {}

  /* b573 (المالك): تحميل المدينة (wasm 523 كيلو + env 264 + موديلات المشاة 488) مبقى
     بيبدأ غير بعد ما اللاعب يدوس «ابدأ» على شاشة التحميل — قبل كده كان كله بيتحمّل
     وهو مستني، واللوبي مكانش بيبان غير بعد 1.3 ميجا زيادة. */
  if (!QA_REQUESTED) {
    window.ct4BootPhase?.('await-start');
    stopBootTicker();   // b583: العدّاد ميزحفش الشريط وهو مستني الضغط
    await new Promise((resolve) => {
      const b = document.getElementById('bootStart');
      const bar = document.getElementById('bar'), msg = document.getElementById('bmsg');
      /* b573: الغلاف لازم يبقى فوق كل حاجة وواضح وقت الزرار — كان بيتلمس عليه باد
         الدريكسيون (elementFromPoint رجّع زرار «يمين» مكان «ابدأ»). */
      try {
        const bo = document.getElementById('boot');
        if (bo) { bo.style.zIndex = '999'; bo.style.opacity = '1'; bo.style.display = 'flex'; bo.style.pointerEvents = 'auto'; }
      } catch (e) {}
      if (bar) bar.style.width = '30%';
      if (msg) msg.textContent = t('دوس «ابدأ» عشان نحمّل المدينة');
      const note = document.getElementById('bootNote');
      if (note) note.textContent = t('المدينة هتتحمّل بعد الضغط — التحميل بياخد ثواني على الشبكة البطيئة');
      if (!b) return resolve();
      b.classList.add('on');
      b.addEventListener('click', () => { b.classList.remove('on'); resolve(); }, { once: true });
    });
    window.ct4BootPhase?.('world');
    startBootTicker(t('بنحمّل المدينة…'));
  }

  await stage(0.22, 'رسم شوارع المدينة…');
  // b303: stencil مش مستخدم في اللعبة — بنوفّر الـbuffer (كان true).
  // الـantialias: مقفول على الموبايل افتراضيًا، و?ct4aa=1/0 بتفتحه/تقفله قسرًا
  // عشان مينا تعمل A/B على موبايل حقيقي وتقرر بالأرقام مش بالرأي.
  const aaParam = QP.get('ct4aa');
  AA_ON = aaParam === null ? (q.key !== 'mobile') : (aaParam === '1');
  engine = new Engine(canvas, true, { stencil: false, antialias: AA_ON, powerPreference: 'high-performance' }, true);
  // b304: على الموبايل الدقة بقت محسوبة من قياس (renderScale)، مش رقم ثابت
  if (q.key === 'mobile') applyRenderScale(engine, initialRenderScale()); else engine.setHardwareScalingLevel(q.scaling);
  scene = new Scene(engine);
  scene.clearColor = new Color4(0.55, 0.65, 0.78, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  // b329: ستارة ضباب على حد العالم — الأرضية البنية كانت بتبان لحد الأفق لما اللاعب يوصل الحد.
  try {
    const hazeMat = new StandardMaterial('edgeHaze', scene);
    hazeMat.disableLighting = true;
    hazeMat.emissiveColor = new Color3(0.84, 0.80, 0.71);
    hazeMat.alpha = 0.96;
    // تدرّج شفافية راسي: كثيف تحت وبيختفي فوق — عشان الستارة متغطيش السما
    try {
      const grad = new DynamicTexture('edgeHazeGrad', { width: 4, height: 128 }, scene, false);
      const gx = grad.getContext();
      const lg = gx.createLinearGradient(0, 0, 0, 128);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.55, 'rgba(255,255,255,0.55)');
      lg.addColorStop(1, 'rgba(255,255,255,1)');
      gx.fillStyle = lg; gx.fillRect(0, 0, 4, 128);
      grad.update(false);
      grad.hasAlpha = true;
      hazeMat.opacityTexture = grad;
    } catch (e) {}
    hazeMat.backFaceCulling = false;
    hazeMat.fogEnabled = false;
    const haze = MeshBuilder.CreateCylinder('edgeHaze', { height: 110, diameter: 980, tessellation: 40, sideOrientation: Mesh.DOUBLESIDE }, scene);
    haze.material = hazeMat;
    haze.position.y = 40;
    haze.isPickable = false;
    haze.applyFog = false;
    scene.edgeHaze = haze;
  } catch (e) {}

  scene.ambientColor = new Color3(0.40, 0.37, 0.32);
  scene.skipPointerMovePicking = true;
  scene.autoClearDepthAndStencil = true;

  cam = new TargetCamera('cam', camPos, scene);
  /* b304: الـFOV في Babylon رأسي. على ٣٩٠×٨٤٤ الرأسي كان 0.86 rad = ٢٢° أفقي بس — كاميرا ضيقة
     جدًا وإحساس إن العربية مزنوقة. 1.22 rad = ≈٣٦° أفقي على الرأسي، و0.9 على الأفقي
     (نفس الرقم على الأفقي كان هيبقى ≈٩٠°). */
  cam.minZ = 0.5; cam.maxZ = 250;
  cam.updateUpVectorFromRotation = true;
  cam.fov = fovForViewport(engine);
  if (FEEL) { try { cam.fovMode = 1; } catch (e) {} }   // b429: الزاوية بتتقري أفقية
  cam.inertia = 0; cam.speed = 0;
  scene.activeCamera = cam;

  await stage(0.3, 'تحميل بيئة الإضاءة…');
  /* b615: الشريط كان بيقف على ٣٠٪ (٦٣ من ٢١٠ بكسل) ١٠ ثواني — التلتة دول هما اللي
     بيتقاسوا دلوقتي عشان نعرف مين فيهم البطيء على الموبايل. */
  let _t0 = performance.now();
  const _mark = (what) => { const n = performance.now(); try { console.warn('[BOOT] ' + what + ' ' + Math.round(n - _t0) + 'ms'); } catch (e) {} _t0 = n; };
  /* b616 (قياس): إنشاء بيئة الإضاءة كان بيقف بالشريط على ٣٠٪ أكتر من ١٠ ثواني على جهاز
     بطيء (٤× CPU throttle). بقى بيتأجل لحد ما اللعبة ترسم أول فريمات — الشريط بيكمّل،
     والانعكاسات بتيجي بعدها بلحظة. */
  try {
    /* b1056 (الإدارة/عبده): الـenv (٢٦٤ ك.ب) كان بيتطلب مع أول تحليل للباندل، والكومنت
       فوق بيقول إنه بيتأجل والكود مكانش بيعمل كده. بقى بيتطلب **بعد أول فريم** — اللاعب
       يشوف الشارع الأول، والانعكاسات بتيجي بعده بلحظة. */
    let envLoaded = false;
    const loadEnvTex = () => {
      if (envLoaded) return;
      envLoaded = true;
      try {
        // اسم الملف اللي build.mjs بيشحنه فعلاً — كان 'env.b1.env' فالماب عمره ما اتحمّل (404 كل مرة)
        envTex = CubeTexture.CreateFromPrefilteredData('environmentSpecular.env', scene);
        scene.environmentTexture = envTex;
      } catch (e) { console.warn('env', e); }
      _mark('env');
    };
    try { scene.onAfterRenderObservable.addOnce(loadEnvTex); } catch (e) { loadEnvTex(); }
  } catch (e) { console.warn('env', e); }
  _mark('env-deferred');

  skyDome = MeshBuilder.CreateSphere('sky', { diameter: 1400, segments: 20, sideOrientation: Mesh.BACKSIDE }, scene);
  const skyMat = new StandardMaterial('skyMat', scene);
  skyMat.disableLighting = true; skyMat.emissiveColor = new Color3(1, 1, 1);
  skyMat.diffuseColor = new Color3(0, 0, 0);   // b1012: مفيش إضاءة على القبة — الإيميسيف بس
  skyMat.backFaceCulling = false;
  skyMat.fogEnabled = false;
  skyMat.fogEnabled = false;
  skyDome.material = skyMat; skyDome.isPickable = false; skyDome.infiniteDistance = true;
  /* b1015: القبة مبتكتبش عمق — أي حاجة بعدها (مبانٍ/مرور) بترسم فوقها مهما كان بعدها. */
  try { skyMat.disableDepthWrite = true; skyDome.renderingGroupId = 0; } catch (e) {}
  _mark('sky');

  sun = new DirectionalLight('sun', TOD[timeKey].sunDir.clone(), scene);
  sun.intensity = TOD[timeKey].sunI;
  sun.diffuse = Color3.FromHexString(TOD[timeKey].sun);
  sun.shadowMinZ = 1; sun.shadowMaxZ = 220;
  ambLight = new HemisphericLight('amb', new Vector3(0, 1, 0), scene);
  // b-real1: الهوا القاهري دافي — السما أقل زرقة والانعكاس من الرمل والحيطان البيج
  ambLight.diffuse = new Color3(0.83, 0.80, 0.86);
  ambLight.groundColor = new Color3(0.42, 0.33, 0.22);

  // المستويات اللي مفيهاش ظلال (متوسط) مكانش لازم تدفع خرائط ظل من الأول
  if (q.shadow > 0) {
    shadowGen = null;   // b440: مفيش ظلال في أي preset (الملف اتشال من الباندل)
    markShadowPass();
  }
  /* b953 (الإدارة): الظلال مكانتش موجودة خالص — مش متطفية على الموبايل بس: مفيش
     ShadowGenerator في المشروع من b440 (اتشال من الباندل)، وscene.shadowsEnabled=false،
     وapplyPerfLevel بيقفلها عند أي مستوى ≥١. هنا بنرجّعها **خلف فلاج** بخريطة ظل
     صغيرة حوالين اللاعب بس (مش المشهد كله) — ده أرخص شكل للظل الاتجاهي. */
  if (SHADOWS_ON) {
    try {
      /* b1060 (الإدارة/فريق المدينة ٢): الظل الاتجاهي بقى كاسكيدين ماشيين مع العربية.
         المشكلة قبل كده: مولد واحد ٥١٢ على مربّع ±١٥م (٥٫٩ سم/تكسيل) — أي مبنى أبعد
         من ١٥م كان برّه الصندوق أصلًا فمش بيكاست. دلوقتي:
           كاسكيد قريب 2048 على ~±٢٨م (٢٫٧ سم/تكسيل) = مبانى + بروبس + عربيات + مشاة
           كاسكيد بعيد 1024 لآخر مدى الرسم = مبانى بس
         و«تثبيت الكاسكيدات» بيعمل سنترة على شبكة تلقائيًا (مفيش رعشة وأنت سايق).
         على الموبايل بينزل لـ١٠٢٤/٥١٢، وعند perfLevel ≥٢ بيتشال خالص. */
      /* b1066 (الإدارة): اللى طلع لايف كان ١٠٢٤/٢ كاسكيد لأنى كنت بنزّل على الموبايل
         حسب الـuser-agent — والتليفون الحقيقى طلع mobile فخد النسخة الأصغر. المطلوب
         هو ٢٠٤٨ و٣ كاسكيد على كل الأجهزة؛ التخفيض لو لزم بيحصل بالجودة مش بالحجم. */
      /* b1069 (الإدارة): الكاسكيدات كانت بتتحسب (casters 227) ومفيش ظل بيوصل
         للأسفلت. رجعنا للمولّد العادى اللى كان شغال فى المشروع قبل b440 — بس
         بمربّع كبير (٢٠٤٨ على ±٤٢م = ٤٫١ سم/تكسيل) بيمشى مع العربية، وبفلتر
         PCF (رقمه ٦ فى بابل — ده اللى كان بيقراه الفريق). مفيش كاسكيدات: تمريرة
         واحدة، أقل مخاطرة، ونفس الظل الظاهرى. */
      /* b1081 (الإدارة — اختبار): بنسيب بابل يحسب حدود خريطة الظل من الـcasters
         نفسها بدل ما نحطها بالإيد مع هوك بيحرّك النور كل فريم. لو الخريطة بقت
         فيها محتوى، يبقى السبب كان الـfrustum اليدوى. */
      /* b1082 (الإدارة): القياس أثبت إن تمريرة الظل بترسم **draw call واحد** بس
         من ١٩٣ caster. السبب: النور مكانه (0,0,0) — على الأرض بالحرف — و
         shadowMinZ=1 بيقص أى حاجة قريبة، فكل المبانى برّه الـfrustum.
         الحل: النور يتقعد **بعيد فوق** فى اتجاه الشمس بالنسبة للعربية، والمدى
         يغطى المسافة للنور. */
      /* b1234: حدود الخريطة اليدوية كانت بتقصّ كل حاجة. القياس: خريطة فاضية
         (mean 1.0) مهما كان الكاستر. رجعنا لبابل يحسب الحدود من الكاسترز. */
      sun.autoUpdateExtends = true;
      sun.autoCalcShadowZBounds = true;
      try { sun.shadowFrustumSize = null; } catch (e) {}
      sun.orthoLeft = -42; sun.orthoRight = 42; sun.orthoTop = 42; sun.orthoBottom = -42;
      sun.shadowMinZ = 1; sun.shadowMaxZ = 320;
      /* b1075 (الإدارة — الأداء): الظل مش ظاهر لحد دلوقتى، وتمريرة الظل بتتدفع
         كاملة (٢٠٤٨×٢٠٤٨ = ٤ مليون بكسل عمق كل فريم). نزّلناها لـ١٠٢٤ (٤× أرخص)
         وقلّلنا الـcasters للى ليه ظل بيتشاف: المبانى والعربية والمرور.
         لما الظل يشتغل الشكل هيتظبط على ١٠٢٤ من غير ما ندفع تانى. */
      shadowGen = new ShadowGenerator(2048, sun);
      /* b1083 (الإدارة — اختبار): الفلتر بقى NONE (أرخص وأبسط مسار فى بابل).
         لو الظل ظهر كده يبقى شيدر الـPCF هو اللى مش موجود فى الباندل المشطوب. */
      /* b1235: الظل بقى يبان (b1234) بس بحواف مكسّرة — ١٠٢٤ فوق ٨٤ م = ٨ سم/بكسل.
         خريطة ٢٠٤٨ + PCF. التكلفة المقاسة: tri +0.19% بس. */
      shadowGen.usePercentageCloserFiltering = true;
      shadowGen.filteringQuality = 1;
      shadowGen.filter = ShadowGenerator.FILTER_NONE;
      /* b1234: bias 0.006 + normalBias 0.03 على خريطة ١٠٢٤ فوق ٨٤ متر (٨ سم/بكسل)
         كان بيبعد الظل كله. الأرقام دى اتقاست بالعين: قبلها ولا ظل، بعدها ظل واضح. */
      shadowGen.darkness = 0.8;
      shadowGen.bias = 0.00005;
      shadowGen.normalBias = 0.0;
      shadowGen.transparencyShadow = false;
      scene.shadowsEnabled = true;
      /* b1070 (الإدارة): اختبار حاسم — ?shadowtest=1 بيحط بوكس ٣م فوق الأسفلت
         بماتيريال StandardMaterial بسيط. لو البوكس عمل ظل تبقى المشكلة فى مواد
         الأرض/العربية؛ لو ما عملش تبقى فى الـlight أو الـshadow map نفسه. */
      try {
        if (/[?&]shadowtest=1/.test(location.search)) {
          const tb = MeshBuilder.CreateBox('shadowTestBox', { size: 3 }, scene);
          tb.position.set(0, 3.4, 62);
          const tm = new StandardMaterial('shadowTestMat', scene);
          tm.diffuseColor = new Color3(0.85, 0.22, 0.15);
          tm.specularColor = new Color3(0.1, 0.1, 0.1);
          tb.material = tm; tb.isPickable = false; tb.receiveShadows = true;
          shadowGen.addShadowCaster(tb);
          /* b1071 (الإدارة): المستقبل لازم يكون حاجة معروفة — بلاكين رمادى ٤٠×٤٠م
             فوق الأسفلت بـ٢٠ سم. ظل عليه = الـlight والـmap تمام والعيب فى
             ماتيريال الأسفلت. مفيش ظل عليه = العيب فى الـlight نفسه. */
          const gp = MeshBuilder.CreateGround('shadowTestPlane', { width: 40, height: 40 }, scene);
          gp.position.set(0, 0.2, 62);
          const gm = new StandardMaterial('shadowTestPlaneMat', scene);
          gm.diffuseColor = new Color3(0.55, 0.55, 0.55);
          gm.specularColor = new Color3(0.02, 0.02, 0.02);
          gp.material = gm; gp.isPickable = false; gp.receiveShadows = true;
          window.__ct4ShadowTest = () => ({ box: tb.position.asArray(), casters: shadowGen.getShadowMap().renderList.length });
        }
      } catch (e) {}
      /* b1074 (الإدارة): تشخيص الظل بالأرقام + إصلاح شامل بنداء واحد.
         __ct4ShadowDiag()  -> كل الأرقام اللى الإدارة طلبتها
         __ct4ShadowBrute() -> يجبر الخريطة تتحدث كل فريم، ويحط كل ميش كـcaster،
                               ويعلّم كل المواد dirty. لو الظل ظهر بعدها يبقى
                               المشكلة كانت فى التسجيل، ولو ما ظهرش يبقى فى النور. */
      try {
        const smap = () => (shadowGen && shadowGen.getShadowMap ? shadowGen.getShadowMap() : null);
        window.__ct4ShadowDiag = () => {
          const sm = smap();
          let darkMats = 0, receivers = 0;
          try {
            for (const m of scene.meshes) {
              if (!m || !m.receiveShadows) continue;
              receivers++;
              const mm = m.material;
              if (mm && (mm.disableLighting || mm.unlit)) darkMats++;
            }
          } catch (e) {}
          return {
            hasGen: !!shadowGen,
            refreshRate: sm ? sm.refreshRate : null,
            renderList: sm && sm.renderList ? sm.renderList.length : null,
            lightIsSun: !!(shadowGen && shadowGen.getLight && shadowGen.getLight() === sun),
            mapSize: sm ? sm.getSize() : null,
            filter: shadowGen ? shadowGen.filter : null,
            sunShadowEnabled: sun ? sun.shadowEnabled : null,
            shadowsEnabled: scene.shadowsEnabled,
            sunPos: sun ? sun.position.asArray().map((v) => +v.toFixed(1)) : null,
            sunDir: sun ? sun.direction.asArray().map((v) => +v.toFixed(2)) : null,
            sunIntensity: sun ? sun.intensity : null,
            ambIntensity: ambLight ? ambLight.intensity : null,
            receivers,
            receiversWithUnlitMaterial: darkMats,
            ortho: sun ? [sun.orthoLeft, sun.orthoRight, sun.orthoTop, sun.orthoBottom] : null,
            zRange: sun ? [sun.shadowMinZ, sun.shadowMaxZ] : null
          };
        };
        /* b1077 (الإدارة): بديل آلى لفحص الـInspector — بنقرا بكسلات خريطة الظل
           نفسها. لو الخريطة مسطّحة (min == max) يبقى التمريرة مش بترسم حاجة؛
           لو فيها تباين يبقى التمريرة شغالة والمشكلة فى القراءة (sampling). */
        /* b1078: عدّاد تمريرة الظل — هل بترسم فعلًا؟ بنقيس عدد الـdraw calls
           اللى بتتصرف جوه تمريرة الخريطة نفسها (before/after observables). */
        try {
          let passCount = 0, passDrawn = 0, passLastAt = 0, _d0 = 0;
          /* b1095 (الإدارة): كام فيرتكس بيروح فى باس الظل وكام فى الباس العادى.
             glTri بيعد من نداءات WebGL نفسها — رقم CPU-side صحيح من أى جهاز. */
          let _tri0 = 0, shadowTriSum = 0, shadowFrames = 0, shadowTriLast = 0;
          shadowGen.onBeforeShadowMapRenderObservable.add(() => {
            passCount++; passLastAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());
            try { _tri0 = glTri; } catch (e) {}
            try { const dc = scene.getEngine()._drawCalls; _d0 = (dc && typeof dc.current === 'number') ? dc.current : (dc || 0); } catch (e) {}
          });
          shadowGen.onAfterShadowMapRenderObservable.add(() => {
            try { const dc = scene.getEngine()._drawCalls; const d1 = (dc && typeof dc.current === 'number') ? dc.current : (dc || 0); passDrawn = d1 - _d0; } catch (e) {}
            try { const dd = glTri - _tri0; if (dd >= 0) { shadowTriSum += dd; shadowTriLast = dd; shadowFrames++; } } catch (e) {}
          });
          window.__ct4ShadowCost = () => ({
            shadowTriPerFrame: shadowFrames ? Math.round(shadowTriSum / shadowFrames) : null,
            shadowTriLast, frames: shadowFrames
          });
          window.__ct4ShadowPass = () => ({
            passCount, lastDrawn: passDrawn,
            lastAt: passLastAt ? Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - passLastAt) : null,
            renderList: shadowGen.getShadowMap().renderList.length,
            refreshRate: shadowGen.getShadowMap().refreshRate
          });
        } catch (e) {}
        window.__ct4ShadowMapStats = async () => {
          try {
            const sm = smap();
            if (!sm) return { err: 'no shadow map' };
            const sz = sm.getSize();
            const buf = await sm.readPixels();
            if (!buf) return { err: 'readPixels returned null', w: sz.width, h: sz.height };
            const n = buf.length;
            const step = Math.max(1, Math.floor(n / 200000));
            let mn = 1e9, mx = -1e9, sum = 0, zeros = 0, c = 0;
            for (let i = 0; i < n; i += step) {
              const v = buf[i];
              if (v < mn) mn = v; if (v > mx) mx = v; sum += v;
              if (v === 0) zeros++; c++;
            }
            return { w: sz.width, h: sz.height, len: n, min: mn, max: mx, mean: +(sum / c).toFixed(3), zeroFrac: +(zeros / c).toFixed(3), head: Array.from(buf.slice(0, 6)) };
          } catch (e) { return { err: String(e && e.message) }; }
        };
        window.__ct4ShadowBrute = () => {
          const sm = smap();
          let added = 0;
          try {
            if (sm) sm.refreshRate = 1;
            if (sun) sun.shadowEnabled = true;
            scene.shadowsEnabled = true;
            for (const m of scene.meshes) {
              try {
                if (m && m.getTotalVertices && m.getTotalVertices() > 0 && shadowGen) { shadowGen.addShadowCaster(m, false); added++; }
                if (m && m.getClassName && m.getClassName() === 'InstancedMesh' && m.sourceMesh) m.sourceMesh.receiveShadows = true;
                else if (m) m.receiveShadows = true;
              } catch (e) {}
            }
            for (const mm of scene.materials) { try { if (mm.unfreeze) mm.unfreeze(); if (mm.markAsDirty) mm.markAsDirty(1); } catch (e) {} }
          } catch (e) {}
          return { added, renderList: sm && sm.renderList ? sm.renderList.length : null, refreshRate: sm ? sm.refreshRate : null };
        };
      } catch (e) {}
      /* b1073 (الإدارة): الهوك اللى مينا بيناديه من الكونسول — مفيش URL ولا timing. */
      try {
        window.__ct4ForceLight = (amb, sunI) => {
          window.__ct4LightOverride = { amb: (amb === undefined ? 0 : +amb), sunI: (sunI === undefined ? 2.0 : +sunI) };
          if (ambLight) ambLight.intensity = window.__ct4LightOverride.amb;
          if (sun) sun.intensity = window.__ct4LightOverride.sunI;
          return {
            amb: ambLight ? ambLight.intensity : null,
            sun: sun ? sun.intensity : null,
            casters: shadowGen && shadowGen.getShadowMap() ? shadowGen.getShadowMap().renderList.length : null,
            shadowsEnabled: scene.shadowsEnabled,
            mapSize: shadowGen && shadowGen.getShadowMap() ? shadowGen.getShadowMap().getSize() : null,
            filter: shadowGen ? shadowGen.filter : null
          };
        };
        window.__ct4NoLightOverride = () => { window.__ct4LightOverride = null; return 'cleared'; };
      } catch (e) {}
      /* b1072 (الإدارة): اختبار الإضاءة — ?lighttest=1 بيطفي الـhemispheric تمامًا
         ويرفع الـdirectional. لو الظل ظهر يبقى المشكلة إن الإضاءة الظاهرة كانت من
         الـambient والظل بيغمّق مساهمة الشمس بس (فكان غير مرئى). */
      try {
        if (/[?&]lighttest=1/.test(location.search)) {
          if (ambLight) ambLight.intensity = 0;
          if (sun) sun.intensity = Math.max(sun.intensity, 1.5);
          window.__ct4LightTest = () => ({
            sun: sun ? sun.intensity : null,
            amb: ambLight ? ambLight.intensity : null,
            casters: shadowGen && shadowGen.getShadowMap() ? shadowGen.getShadowMap().renderList.length : null,
            shadowsEnabled: scene.shadowsEnabled,
            mapSize: shadowGen && shadowGen.getShadowMap() ? shadowGen.getShadowMap().getSize() : null,
            filter: shadowGen ? shadowGen.filter : null
          });
        }
      } catch (e) {}
      /* b955 (مينا): أول ما العربية تظهر كان فيه ثانية بـ٤ فريم — كومبايل شيدر تمريرة
         عمق الظل. بنسخّن الشيدر قبل اللعب بمكعّب تحت الأرض (مش باين للاعب) عشان
         الكومبايل يحصل في الإقلاع مش في وش اللاعب. */
      try {
        const warm = MeshBuilder.CreateBox('shadowWarm', { size: 2 }, scene);
        warm.position.set(0, -6, 62);
        warm.isPickable = false;
        warm.material = null;
        shadowGen.addShadowCaster(warm, false);
        setTimeout(() => { try { warm.dispose(); } catch (e) {} }, 9000);
      } catch (e) {}
    } catch (e) { try { console.warn('shadows', e && e.message); } catch (x) {} shadowGen = null; }
    /* b1063 (QA): تشخيص الظل من الكومسول — عشان أى قياس يبقى على حالة حقيقية مش تخمين. */
    try {
      window.__ct4ShadowInfo = () => { try {
        const sm = shadowGen && shadowGen.getShadowMap ? shadowGen.getShadowMap() : null;
        return {
          on: !!shadowGen, enabled: scene.shadowsEnabled,
          size: sm ? sm.getSize() : null, casters: sm && sm.renderList ? sm.renderList.length : 0,
          filter: shadowGen ? shadowGen.filter : null,
          cascades: shadowGen && shadowGen.numCascades !== undefined ? shadowGen.numCascades : null,
          cityCasters: window.__ct4ShadowCityCasters || 0,
          receivers: scene.meshes.filter((m) => m.receiveShadows).length,
          sunPos: sun.position.asArray().map((v) => +v.toFixed(1)),
          sunDir: sun.direction.asArray().map((v) => +v.toFixed(2))
        };
      } catch (e) { return { err: String(e && e.message) }; } };
    } catch (e) {}
  }

  _mark('lights+shadows');
  await stage(0.36, 'تجهيز الجو والظلال…');
  await stage(0.42, 'بناء وسط البلد وميدان التحرير…');
  /* b458: الفيزياء بتتحمّل بعد ما المدينة والمشهد اتبنوا — مش قبلهم.
     على نت بطيء الملف (1.44MB) كان بينافس الباندل على نفس الأنبوب،
     فالاتنين كانوا بيتقاسمروا العرض. دلوقتي بينزل بعد ما الباندل خلص. */
  /* b516 (المالك/مينا): المهلة كانت ٢٠ ثانية — على نت موبايل بطيء الملف (١٫٤ ميجا) كان بيعدّي
     العشرين، فاللعبة ترمي المحاولة وتنزّله تاني من الأول: ٢٠ + ٢٠ = ~٤٠ ثانية واللاعب شايف
     «بنحاول نشغّل محرك الفيزياء تاني…». المهلة بقت ٤٥ ثانية عشان المحاولة الأولى تكمّل. */
  try { await initRapierWasm(undefined, 45000); }
  catch (firstError) {
    console.warn('Rapier first attempt failed', firstError);
    window.ct4BootPhase?.('wasm', { retry:true });
    progress(0.42, isEn() ? 'Retrying the physics engine…' : 'بنحاول نشغّل محرك الفيزياء تاني…');
    try { await initRapierWasm(); }
    catch (error) {
      throw Object.assign(new Error('Rapier failed after two attempts', { cause: error }), {
        bootMessage: isEn() ? 'The physics engine did not load. Check your connection and try again.' : 'محرك الفيزياء ما اتحمّلش. اتأكد من النت وجرّب تاني.'
      });
    }
  }
  window.ct4BootPhase?.('wasm-ready');
  world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const gBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0));
  const groundCol = world.createCollider(RAPIER.ColliderDesc.cuboid(600, 0.5, 600).setFriction(0.9), gBody);
  groundColliderHandle = groundCol.handle;
  colliderNames.set(groundCol.handle, 'ground');

  city = buildCity(scene, q, {});
  palmCamera=palmCameraIndex(city.palms);
  await stage(0.58, 'تجهيز الشوارع والحواجز…');
  // البلوك مش حاجز لحد حرفه: الرصيف (٤ م) مسموح للمشي عليه، والحاجز بقى على المبنى نفسه
  // (طلب المالك: «خليني أقدر أمشي على الرصيف عادي»). قبل كده كان البلوك كله جسم صلب
  // فالعربية كانت بتتوقف على حرف الأسفلت.
  for (const b of city.BLOCKS) {
    // الميدان والمتحف والمجمع مش بلوكات سكنية: الميدان لازم يبقى مفتوح للعربية
    // (كان بيقف على حيطة مش ظاهرة عند حرفه)، والمتحف/المجمع لهم كولايدرز خاصة بيهم.
    if (b.skip) continue;
    /* b606 (المالك/مينا): كوليدر البلوك كان لازق في حرف الشارع بالظبط، فأي ميل بسيط
       بيرشّ العربية على العمارة (زنقة city block متكررة على خط واحد). بقى فيه هامش
       ١.٥ م جوّه البلوك فوق عرض الرصيف، فمفيش كوليدر جوه الشارع. */
    const SW = 4;   // عرض الرصيف — لازم يطابق SW في city.js
    let x0 = b.x0 + SW, x1 = b.x1 - SW, z0 = b.z0 + SW, z1 = b.z1 - SW;
    /* b607 (المالك/مينا): زنقة «city block» متكررة على خط واحد = كوليدر بلوك جوّه الشارع.
       بقى كل بلوك بيتقصّ على حدود ممرات الشوارع (STREETS) + هامش ٠.٦ م، فمستحيل يبقى
       فيه كوليدر مبنى جوه الأسفلت. */
    const cr = clipToStreets(x0, x1, z0, z1);
    if (!cr) continue;
    x0 = cr[0]; x1 = cr[1]; z0 = cr[2]; z1 = cr[3];
    const w = x1 - x0, d = z1 - z0;
    if (w < 2 || d < 2) continue;
    // b323: ارتفاع الحاجز ٣م بدل ١٨م — ٣م كفاية توقف أي عربية، و١٨م كان بيخلّي
    // أشعة الكاميرا والاستعلامات تشوف حيطة مش موجودة فوق السطح.
    const rb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation((x0 + x1) / 2, 1.5, (z0 + z1) / 2));
    /* b822 (الإدارة): احتكاك المباني كان بيخلّي العربية «تلزق» في الحيطة عند الكورنر.
       احتكاك ٠.١٥ = بتزحف على طول الحيطة بدل ما تقف. */
    colliderNames.set(world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, 1.5, d / 2).setFriction(0.15), rb).handle, 'city block');
    /* b1219 (الإدارة/مينا): رُكن العربية كان بيتعلّق فى رُكن البلوك — الرُكن الحاد
       بيدّى نورمال قطرى بيقفل العربية. الحل: تدوير الأركان بأسطوانة ٠٫٤ م على نفس
       الجسم. الوشوش مكانها بالحرف، والعربية بتتزحلق حوالين الرُكن بدل ما تشبك.
       ?roundcorners=0 يرجّع الحاد للمقارنة. */
    try {
      /* b1221: **الافتراضى رجع حاد.** القياس A/B على نفس المكان: بالأسطوانات
         (٠٫٤ م بارزة من الرُكن) العربية وقفت عند (−١٤٫٦,−١٨٫٢) صفر كم/س والمحرك
         ٨١٩١ نيوتن، والتلامس اسمه `city corner` بنورمال (٠٫٢٦, ٠, −٠٫٩٦) — يعنى
         **الأسطوانة نفسها بقت الحاجز**. من غيرها: ١٨٫٢ متر و١٤ كم/س من غير وقفة.
         فالتدوير بقى **اختيارى** `?roundcorners=1` ومش افتراضى. */
      const ROUND = (() => { try { return new URLSearchParams(location.search).get('roundcorners') === '1'; } catch (e) { return false; } })();
      if (ROUND) {
        const R = 0.4, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        for (const [px, pz] of [[x0, z0], [x0, z1], [x1, z0], [x1, z1]]) {
          const cc = world.createCollider(RAPIER.ColliderDesc.cylinder(1.5, R).setFriction(0.15).setTranslation(px - cx, 0, pz - cz), rb);
          colliderNames.set(cc.handle, 'city corner');
        }
      }
    } catch (e) {}
  }
  /* b493 (مينا/المالك): العربية كانت بتطلع الرصيف وتزنق في واجهة المحل — ٣ نقط
     متكررة. الرصيف بقى حاجز صلب للعربية: كولайдер منخفض (٠٫٦م) على حرف الرصيف
     لكل شارع، مقطوع عند التقاطعات عشان اللف يفضل مفتوح. المشاة مش بتتأثر —
     هم بيمشوا على مسارات مش فيزيا. */
  /* b584 (مينا/المالك): الحواجز دي كانت بتشتغل بـ?kerb=1 بس. القياس على b583: العربية
     بتطلع على الرصيف (0.79 → 0.85 → 0.89)، السرعة صفر، وبعد ~8 ث «رجّعتك للطريق».
     8 مرات في جولة 216 ث — ده اللي كان بيوقف كل مشوار. الحواجز بقت شغالة افتراضيًا،
     و?kerb=0 بيقفلها لو احتجنا نقارن. */
  try {
    if (/[?&]kerb=0/.test(location.search)) throw 0;
    const KERB_H = 0.6, KERB_W = 0.4;
    for (const st of STREETS) {
      const cross = STREETS.filter((o) => o.axis !== st.axis).map((o) => ({ c: o.c, w: o.w })).sort((a, b) => a.c - b.c);
      // حدود الشارع الطولي مع طرح نص عرض الشوارع المتقاطعة + هامش
      let cur = st.from;
      const segs = [];
      for (const x of cross) {
        const a = x.c - x.w / 2 - 1.6, b = x.c + x.w / 2 + 1.6;
        if (a > cur) segs.push([cur, Math.min(a, st.to)]);
        cur = Math.max(cur, b);
      }
      if (cur < st.to) segs.push([cur, st.to]);
      for (const [s0, s1] of segs) {
        if (s1 - s0 < 4) continue;
        for (const sd of [-1, 1]) {
          const off = st.c + sd * (st.w / 2 + KERB_W / 2);
          const mid = (s0 + s1) / 2, len = (s1 - s0) / 2;
          const cx = st.axis === 'z' ? off : mid;
          const cz = st.axis === 'z' ? mid : off;
          const hx = st.axis === 'z' ? KERB_W / 2 : len;
          const hz = st.axis === 'z' ? len : KERB_W / 2;
          /* b896 (الإدارة): **منحدر** بدل حيطة أو sensor — ارتفاع ٠٫٢٥ م على مسافة ١٫٢ م
             (≈١١٫٨°). العربية تقدر تطلع الرصيف، ومفيش وقفة ميتة على حرف حاد. */
          const RAMP_LEN = 1.2, RAMP_H = 0.25, RAMP_T = 0.09;
          const theta = Math.atan2(RAMP_H, RAMP_LEN);
          const slant = Math.hypot(RAMP_LEN, RAMP_H) / 2;
          const ang = sd * theta;
          const sq = Math.sin(ang / 2), cq = Math.cos(ang / 2);
          const rot = st.axis === 'z' ? { x: 0, y: 0, z: sq, w: cq } : { x: -sq, y: 0, z: 0, w: cq };
          const ehx = st.axis === 'z' ? slant : len;
          const ehz = st.axis === 'z' ? len : slant;
          /* b896 (الإدارة): المنحدر اتجرّب وطلع أسوأ — الطيار الآلي ٤/٨ وضرر ١٠٠٪ في ٦٣ ث.
             رجعنا لـ(ب): الكيرب sensor (العربية تعدّي) + **المسار نفسه بقى بعيد ٣٫٥ م عن
             الكيرب و٣٫١٤ م عن البلوك** — الفخ اتقفل من ناحية المسار مش من ناحية الكيرب. */
          const rb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(cx, KERB_H / 2, cz));
          colliderNames.set(world.createCollider(RAPIER.ColliderDesc.cuboid(hx, KERB_H / 2, hz).setFriction(0.8).setSensor(true), rb).handle, 'kerb');
        }
      }
    }
  } catch (e) {}
  const addBoxCollider = (cx, cy, cz, hw, hh, hd, name, rot) => {
    const rb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(cx, cy, cz));
    let cd = RAPIER.ColliderDesc.cuboid(hw, hh, hd);
    if (rot) cd = cd.setRotation(rot);   // بلاطة مايلة (منحدر) بدل حرف رأسي
    colliderNames.set(world.createCollider(cd, rb).handle, name);
  };
  // Physical perimeter is independent of the visual reset, including after very fast impacts.
  for (const [x,z,hx,hz] of [[467.5,0,0.7,500],[-469,0,0.7,500],[0,467.5,510,0.7],[0,-467.5,510,0.7]]) {
    const rb=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x,3,z));
    const c=world.createCollider(RAPIER.ColliderDesc.cuboid(hx,3,hz),rb);
    colliderNames.set(c.handle,'map perimeter'); boundaryWalls.push(c);
  }
  // عوائق المدينة (المتحف/المجمع/جزيرة الميدان) بتيجي من city.js عشان تفضل مطابقة للهندسة
  for (const c of (city.colliders || [])) {
    /* b1161 (الإدارة): عمود نور ٠٫٧٦م على رصيف ٤م كان بيحبس التاكسى بينه وبين الحيطة
       (أنف على الحيطة ٣سم + ركن على العمود ⇒ مفيش مساحة تلف). العمود بقى sensor:
       مش بيوقف العربية. الميش والشكل زي ما هو. */
    if ((c.name || '') === 'lamp post' || (c.name || '') === 'traffic light post') {
      const rbP = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(c.x, c.y, c.z));
      const cP = world.createCollider(RAPIER.ColliderDesc.cuboid(c.hw, c.hh, c.hd).setSensor(true), rbP);
      colliderNames.set(cP.handle, c.name);
      continue;
    }
    let rot = null;
    if (c.rx) { const a = c.rx / 2; rot = { x: Math.sin(a), y: 0, z: 0, w: Math.cos(a) }; }
    else if (c.rz) { const a = c.rz / 2; rot = { x: 0, y: 0, z: Math.sin(a), w: Math.cos(a) }; }
    addBoxCollider(c.x, c.y, c.z, c.hw, c.hh, c.hd, c.name || 'city obstacle', rot);
  }

  await stage(0.7, 'التاكسي والمشاة…');
  taxi = new Taxi(scene, world, q, spawnPose());
  /* b824: تتبّع أي تحريك مباشر لجسم العربية (سبون/إنقاذ/سباق/هوكس فحص) */
  try {
    const _st = taxi.body.setTranslation.bind(taxi.body);
    taxi.body.setTranslation = (v, wake) => {
      try {
        const st = (new Error().stack || '').split('\n').slice(1, 4).map((x) => x.trim().replace(/^at /, '').slice(0, 70));
        tpLog.push({ t: Date.now(), x: +(+v.x).toFixed(1), z: +(+v.z).toFixed(1), kmh: +(Math.abs(taxi.speed || 0) * 3.6).toFixed(1), race: !!(race && race.state && race.state().state && race.state().state !== 'idle'), st });
        if (tpLog.length > 20) tpLog.shift();
      } catch (e) {}
      return _st(v, wake);
    };
    /* b868 (المالك): مين بيصفّر سرعة العربية؟ بنسجّل أي setLinvel بيصفّر عربية ماشية،
       بالسرعة قبل والستاك. ده اللي هيقول سبب «الزنقة بلا تصادم». */
    const _lv = taxi.body.setLinvel.bind(taxi.body);
    taxi.body.setLinvel = (v, wake) => {
      try {
        const kmh = Math.abs(taxi.speed || 0) * 3.6;
        const target = Math.hypot(v && v.x || 0, v && v.z || 0);
        if (target < 0.5 && kmh > 5) {
          const st = (new Error().stack || '').split('\n').slice(1, 5).map((x) => x.trim().replace(/^at /, '').slice(0, 80));
          velLog.push({ t: Date.now(), kmh: +kmh.toFixed(1), x: +taxi.root.position.x.toFixed(1), z: +taxi.root.position.z.toFixed(1), race: !!(race && race.state && race.state() !== 'idle'), st });
          if (velLog.length > 30) velLog.shift();
        }
      } catch (e) {}
      return _lv(v, wake);
    };
  } catch (e) {}
  /* b429: تسارع أعلى ورا الفلاج — قوة الموتور بتتضرب في tuning.power (٨٢٠٠ × fade × power). */
  if (FEEL) { try { taxi.tuning.power = 1.25; } catch (e) {} }
  snapCamera();
  applySpotCam();
  for (const m of taxi.meshes) { if (shadowGen) shadowGen.addShadowCaster(m); m.receiveShadows = true; }
  /* b335: ظل ملامس تحت التاكسي. في b334 الكود ده كان غلط جوّه autoPilot (اللي بيشتغل
     في ?qa=1 بس) فالتاكسي مكانش ليه ظل في اللعب الحقيقي. */
  /* b972 (الإدارة): ظل الملامس كان ٤٫٦ × ٢٫٦ (أوسع من العربية ٤٠ سم على كل جنب) وبيبان
     كبقعة مش ظل. المقاس بقى **٤٫٤ × ١٫٨** (٥ سم زيادة على كل جنب عن جسم ٤٫٣ × ١٫٧)،
     والتدرّج ٠٫٤ عند المركز بدل ٠٫٦٢، وارتفاع ٠٫٠١٥ فوق الأسفلت (كان ٠٫٠٣٥) عشان
     يبان ملزوق في الأرض من غير z-fighting. */
/* b975 (الإدارة/مينا): الظل كان **محورين مقلوبين** — ٥٫٦ على x (العرض) و٢٫٦ على z
     (الطول)، والعربية ١٫٧٤ عرض × ٤٫٣١ طول. فالظل كان أوسع ٣٫٢ مرة وأقصر ١٫٧ م.
     بقى **٢٫٦ عرض × ٥٫٣ طول** = ٤٣ سم بره كل جنب و٥٠ سم بره كل طرف (وسط بين التلاتة). */
  /* b1214 (فريق المركبات): **مفيش ظل تلامس (AO)** — الظل كان ٠٫٤ ومسطّح ٦٥٪ وبعدها
     تلاشى خطّى، فبيبان بقعة باهتة. بقى ٠٫٥٥ بتدرّج ناعم ٤ وقفات + ٤ بقع كاوتش غامقة
     (٠٫٧) تحت العجل بالظبط — ده اللي بيعمل إحساس إن العربية **قاعدة** على الأسفلت. */
  const taxiBlobMesh = MeshBuilder.CreateGround('taxiBlob', { width: 2.8, height: 5.5 }, scene);;
  taxiBlobMesh.material = blobShadowMaterial(scene, 'taxiBlob', 0.55, true);
  taxiBlobMesh.isPickable = false;
  taxiBlobMesh.alwaysSelectAsActiveMesh = true;
  taxiBlobMesh.renderingGroupId = 0;
  taxiBlobMesh.onBeforeRenderObservable.add(() => {
    const tp = taxi.root.position;
    const tq = taxi.root.rotationQuaternion;
    taxiBlobMesh.position.set(tp.x, 0.015, tp.z);
    taxiBlobMesh.rotation.y = tq
      ? Math.atan2(2 * (tq.w * tq.y + tq.x * tq.z), 1 - 2 * (tq.y * tq.y + tq.z * tq.z))
      : (taxi.root.rotation ? taxi.root.rotation.y : 0);
  });
  /* b1214: ٤ بقع تلامس تحت العجل — بتتحرك مع العربية لوحدها (parent = root) */
  try {
    const taxiPads = [];
    const padMat = blobShadowMaterial(scene, 'taxiPad', 0.72, false);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const pad = MeshBuilder.CreateGround('taxiPad', { width: 0.52, height: 0.36 }, scene);
      pad.material = padMat;
      pad.parent = taxi.root;
      pad.position.set(sx * 0.73, 0.018, sz * 1.34);
      pad.isPickable = false;
      pad.alwaysSelectAsActiveMesh = true;
      pad.renderingGroupId = 0;
      pad.isVisible = true;
      taxiPads.push(pad);
    }
    window.__ct4TaxiPads = taxiPads.length;
  } catch (e) {}

  // مباني المدينة مش بترمي ظل: الظل بيتبني كل فريم لكل الـcasters وده كان بيقتل الـFPS
  // على الشاشات الكبيرة. ظل العربية والمرور والمشاة كفاية على مستوى الشارع.
  /* b1060: مبانى المدينة بقت من الـcasters (كان السطر معلّق). الكاسكيد البعيد بياخد
     المبانى بس، والقريب بياخد مبانى + بروبس + عربيات + مشاة. */
  try {
    if (shadowGen && city && city.shadowCasters) {
      let cn = 0;
      for (const m of city.shadowCasters) {
        try { if (m && m.getTotalVertices && m.getTotalVertices() > 0) { shadowGen.addShadowCaster(m, false); cn++; } } catch (e) {}
      }
      window.__ct4ShadowCityCasters = cn;
    }
  } catch (e) {}

  // مسارات المشاة من مولّد المدينة (الشبكة الجديدة) — أي مدينة تدي مساراتها
  const loops = (city.loops && city.loops.length)
    ? city.loops.map((l) => makeLoop(l[0], l[1], l[2], l[3]))
    : [makeLoop(-12, -100, 92, -16), makeLoop(-12, -8, 92, 80)];
  // المرور كله بيترسم في 6 دراو كولس (instancing لكل موديل)، فنقدر نحط عربيات
  // كتير موزعة على الـ22 شارع من غير ما dc يتحرك
  /* b1003 (المالك): «الشارع فاضي». ١١٢ عربية على شبكة ~١٠٠٠×١٠٠٠م = عربية كل ٩ آلاف متر
     مربع، فالشارع بيبان ميت. العدد بقى ٢٠٠ على الديسكتوب و٩٦ على الموبايل — كلهم
     instances على نفس الميشات، فالتكلفة الأساسية مسار كل عربية مش ذاكرة.
     ?cars=N بيتحكم فيه للفحص. */
  const CARS_N = (() => {
    try {
      const v = new URLSearchParams(location.search).get('cars');
      if (v !== null) { const n = parseInt(v, 10); if (isFinite(n) && n >= 0) return n; }
    } catch (e) {}
    return q.key === 'mobile' ? 96 : 200;
  })();
  traffic = createTraffic(scene, world, RAPIER, taxi, FXP.has('notraffic') ? 0 : CARS_N);
  for (const c of traffic.cars) colliderNames.set(c.rb.collider(0).handle, c.node.name + ' (' + c.model + ')');
  /* b847 (المالك): كولایدر الباص الواقف كان بيطلع باسم 'taxi' في physNear — بنسمّيه هنا
     عشان فحص مينا يقول 'parkedBus' بالاسم. */
  try { const pb = traffic.parkedBus ? traffic.parkedBus() : null; if (pb && pb.handle != null) colliderNames.set(pb.handle, 'parkedBus'); } catch (e) {}
  try { autoTierBoot(); } catch (e) {}
  peds = new Pedestrians(scene, 400, loops);
  /* b802 (الإدارة): مسارات مشاة على أرصفة كل الشوارع الرئيسية — قبل كده المسارات كانت
     على شوية شوارع بس، فأي مكان توقف فيه العربية ممكن يكون من غير ولا مسار في الكادر.
     الشريط ٢٫٦ م على الرصيف، وكل ٦٠ م قطعة، والناس بتتوزّع على طوله مش كتلة واحدة. */
  try {
    const extra = [];
    for (const st of STREETS) {
      if (!st || !st.w || !isFinite(st.from) || !isFinite(st.to)) continue;
      const off = st.w / 2 + 1.6;
      for (let t0 = st.from + 4; t0 + 16 < st.to; t0 += 60) {
        const a = t0, b = Math.min(st.to - 4, t0 + 60);
        if (b - a < 16) continue;
        for (const side of [1, -1]) {
          const c = st.c + side * off;
          if (st.axis === 'z') extra.push(makeLoop(c, a, c + 2.6, b));
          else extra.push(makeLoop(a, c, b, c + 2.6));
        }
      }
    }
    if (extra.length && peds.addLoops) {
      peds.addLoops(extra);
      try { console.log('[ct4] sidewalk loops=' + extra.length + ' total=' + peds.loops.length); } catch (e) {}
    }
  } catch (e) {}

  peds.setCount(FXP.has('nopeds') ? 0 : q.peds);
  await stage(0.8, 'تجهيز الإضاءة والجو…');

  setupPipeline();
  ensureGlow();

  applyTime(timeKey, true);

  initInput({ onKey: (k) => {
    if (window.__ct4) window.__ct4.lastKey = k;
    if (k === 'cam') camMode = (camMode + 1) % 3;
    // X: يرجع العربية على أقرب أسفلت فاضي حوالينها (مش للسباون) — نفس منطق الاستعادة
    if (k === 'reset') {
      /* b873 (مينا): «استعادة العربية» ممنوعة جوّه السباق — الإنقاذ على خط المسار هو الطريق. */
      const rs = (race && race.state) ? race.state() : 'idle';
      if (rs !== 'count' && rs !== 'run') restoreCar();
    }
    if (k === 'horn') doHorn();
    if (k === 'mute') toggleMute();
    if (k === 'radio') toggleRadioKey();
    if (k === 'station') nextStationKey();
    if (k === 'map' && map) openBigMap();
    // Esc بيقفل الطبقة اللي فوق بس — مفيش طبقة مفتوحة يبقى يفتح الوقفة
    if (k === 'pause') {
      const top = openModals()[0];
      if (top && top.n === 'screen') { screens.esc(); return; }
      if (top) { top.close(); return; }
      if (screens) screens.esc();
    }
  } });
  driftHud = document.createElement("div"); driftHud.id = "ct4-drift"; driftHud.hidden = true;
  driftHud.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:110px;z-index:35;pointer-events:none;background:#153632;color:#a9f9cf;border:1px solid #42d698;border-radius:12px;padding:5px 12px;font:800 13px Cairo,system-ui";
  document.body.appendChild(driftHud);
  hud = createHUD({ onMap: () => (map && map.toggle ? map.toggle() : null), onQuality: (k) => setQuality(k), onTime: (k) => applyTime(k), onLive: () => weather && weather.setLive(true), onStory: startStoryMode, onGarage: () => (meta ? meta.open('showroom') : (garage && garage.open())), onRace: () => startRace(1), raceAttempts: () => (race && race.attemptsLabel ? race.attemptsLabel() : ''), onChallenges: () => (meta ? meta.open('challenges') : (chals && chals.open())), onPause: () => screens && screens.open('pause'), onControls: () => screens && screens.open('controls'), onLobby: () => goLobby(), onMute: () => toggleMute(), muted: () => (audio ? !!audio.state().mute : false), onRadio: () => toggleRadioKey(), onStation: () => nextStationKey(), stationName: () => (fileRadioOn() ? (radio.state().title || '') : (audio ? audio.state().stationName : '')), perf, jobsRef: () => jobs });
  // Babylon passes instance counts to these same two draw calls.
  for (const name of ['drawElementsType', 'drawArraysType']) {
    const draw = engine[name].bind(engine);
    engine[name] = function (mode, start, count, instances) {
      // b335: رقمين منفصلين — pass المشهد الأساسي وpass خريطة الضل
      if (perf.inShadow) {
        perf.sdraws++;
        if (mode === 0) perf.striangles += (count / 3) * (instances || 1);
      } else {
        perf.draws++;
        if (mode === 0) perf.triangles += (count / 3) * (instances || 1);
      }
      return draw(mode, start, count, instances);
    };
  }
  hud.setQuality(qualityKey); hud.setTime(timeKey);
  jobs = createJobs(scene, taxi, hud);
  /* b589: أول ما المشوار يبدأ، العربية تلف ناحية الراكب بدل ما تبدأ عكسه. */
  try {
    jobs.setFaceTo((x, z) => {
      const p = taxi.root.position;
      const yaw = Math.atan2(x - p.x, z - p.z);
      taxi.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
      try { taxi.body.setLinvel({ x: 0, y: 0, z: 0 }, true); } catch (e) {}
      taxi.syncVisual();
    });
  } catch (e) {}
  story = createStory(scene, taxi, hud, jobs);
  garage = createGarage(taxi, jobs, hud);
  try { collectObstacleBoxes(); } catch (e) {}
  race = createRace(scene, taxi, hud, jobs, traffic, { replay: startRace,
    /* b907: أول ما العدّاد يخلص (state = run) — هنا بيظهر شرح السباق، مش قبل كده. */
    onRaceGo: () => { try { window.__ct4Go = (window.__ct4Go || 0) + 1; } catch (e) {} if (raceTutPending) { raceTutPending = false; try { showRaceTut(); } catch (e) {} } },
    clearance: (x, z) => clearanceAt(x, z),
    obstacleDist: (x, z) => obstacleDist(x, z),
    kerbDist: (x, z) => kerbDist(x, z),   // b889: السهم بيتأكد إن نقطة الإرشاد على أسفلت نضيف
    freeFixAfterRace: () => {
      try {
        const d = eco && eco.state ? eco.state().dmg : 0;
        const w = (jobs && jobs.money) ? jobs.money() : 0;
        const cost = Math.round((d || 0) * 200);
        /* b832 (المالك/مينا): كانت ببلاش بس لو الضرر > ٦٠٪ والمحفظة مش مكفّية —
           فمينا شافت الورشة بتاخد ٢٠٠ ج.م بعد الخسارة. بقى أي ضرر بعد أي سباق = تصليح مجاني. */
        if (d > 0) {
          eco.workshopRepair();
          if (hud && hud.toast) hud.toast('الورشة صلّحت العربية بعد السباق — ببلاش', 3600, 'warn', 'freefix');
        }
      } catch (e) {}
    }, onMenu: () => goMainMenu(),
    /* b857: السباق بيبدأ نضيف — أي ضرر متبقّي من محاولة سابقة بيتشال مع بداية السباق. */
    resetDamage: () => { try { if (eco && eco.state && eco.state().dmg > 0) eco.workshopRepair(); } catch (e) {} },
    world, RAPIER, colliderNames, audio, turbo, traffic, damage: () => eco?.state().dmg, turboAdd: (x) => { try { const st = turbo.state(); turbo.set(Math.min(1, st.meter + x)); } catch (e) {} } });   // b421: الحواجز · b426: صوت/تربو/مرور · b472: زرار القائمة الرئيسية على كارت النتيجة

  /* b797 (الإدارة): شارع الحلبة كان فاضي من المشاة — مسارات المشاة في المدينة مش على
     طريق الحلبة. بنضيف مسارات على حافة طريق الحلبة نفسه (شريط ٢٫٦ م على الجانب)،
     فالمشاة بيتوزّعوا عليه وقت السباق زي أي شارع. */
  try {
    const cm = race && race.circuitForMap ? race.circuitForMap() : null;
    if (cm && cm.pts && cm.pts.length > 12 && peds && peds.addLoops) {
      const made = [], P = cm.pts;
      for (let i2 = 0; i2 + 8 < P.length; i2 += 8) {
        const a = P[i2], b = P[i2 + 8];
        if (!a || !b) continue;
        const off = ((a.roadW || 14) / 2) + 1.8;
        const ox = (a.dz || 0) * off, oz = -(a.dx || 0) * off;
        const ax = a.x + ox, az = a.z + oz, bx = b.x + ox, bz = b.z + oz;
        if (Math.abs(ax - bx) < 8 && Math.abs(az - bz) < 8) continue;
        if (Math.abs(ax - bx) >= Math.abs(az - bz)) made.push(makeLoop(Math.min(ax, bx), az, Math.max(ax, bx), az + 2.6));
        else made.push(makeLoop(ax, Math.min(az, bz), ax + 2.6, Math.max(az, bz)));
      }
      if (made.length) { peds.addLoops(made); try { console.log('[ct4] circuit ped loops=' + made.length); } catch (e) {} }
    }
  } catch (e) {}
  /* b531: وضع الفحص ?test=… لازم يشتغل على الإنتاج — النداء هنا بيشتغل في كل بيلد. */
  try { installTestMode({ jobs: () => jobs, taxi: () => taxi, hud: () => hud }); } catch (e) {}
  chals = createChallenges(scene, taxi, hud, jobs, { onNight: (on) => { try { if (on) { todBeforeNight = timeKey; applyTime('night'); } else applyTime(todBeforeNight || 'sunset'); } catch (e) {} }, canStart: () => !(race && (race.state() === 'count' || race.state() === 'run')) && !(jobs && jobs.state && jobs.state().state !== 'idle'), audio: () => audio, hitCount: () => eco?.hitCount() ?? 0, hitThreshold: () => eco?.hitThreshold ?? null });   // b398: عدّاد الخدوش من نظام التصادم
  // الجراج القديم (٨ عربيات + شروط سمعة) اتقفل: أي مسار قديم بيودّي على المعرض الجديد
  if (garage) garage.open = () => { if (meta) meta.open((eco && eco.state().dmg > 0) ? 'workshop' : 'showroom'); };
  audio = createAudio();
  /* b342: راديو الملفات. مفيش أي تحميل هنا — `load()` بيتنادى بعد أول فريم (شوف تحت). */
  radio = createRadio({ bus: () => (audio ? audio.bus() : null) });
  if (jobs && jobs.setAudio) jobs.setAudio(audio);
  eco = createEconomy(scene, taxi, hud, jobs, { RAPIER, world, colliderNames, clipRect: clipToStreets, blocks: city.BLOCKS,
    islands: [{ x0: SQUARE.cx - 23, x1: SQUARE.cx + 23, z0: SQUARE.cz - 14, z1: SQUARE.cz + 14 }] });
  rescue = createRescue({ taxi, hud, snapCamera, isPaused, isCountdown: () => !!(race && race.state && race.state() === 'count'), onKerbSpin: (on) => { if (audio && audio.setSpin) audio.setSpin(on); },
    /* b1127 (الإدارة): «بتبص على حيطة» — رسالة قصيرة + سهم ناحية الطريق المفتوح. */
    onWallPress: (dir, stuck) => {
      try {
        if (typeof dir === 'number' && isFinite(dir) && hud && hud.setWallArrow) hud.setWallArrow(dir, 3.5);
        /* b1177 (الإدارة/مينا): «ارجع لورا» اتشالت — الرجوع ساعات مابيعملش حاجة، والتعليمات
           الغلط أسوأ من مفيش. الرسالة بقت بتقول المخرج اللى بيشتغل دايمًا: استعادة من القائمة. */
        /* b1195 (الإدارة): التوست كان بيتبلع — الخانتين مشغولين بتوست الكيرب («دوس ▼ للرجوع»)
           اللى بيطلع فى نفس اللحظة. بقى type=danger (أعلى أولوية) وبتوقيت مقفول كل ٦ ثوانى. */
        const _n = (typeof performance !== 'undefined' ? performance.now() : Date.now());
        if (_n - wallToastAt > 6000) {
          wallToastAt = _n;
          if (hud && hud.toast) hud.toast(isEn()
            ? 'Stuck? Recover the car from the menu (\u2630)'
            : 'محشور؟ استعادة العربية من القائمة (\u2630)', 4200, 'danger', 'wall');
        }
      } catch (e) {}
    }, onReset: (kind) => { if (race && race.noteReset) race.noteReset(kind); }, blocks: city.BLOCKS.filter(b => !b.skip), inFare: () => !!(jobs && jobs.state && jobs.state().state === 'drop'), inTrip: () => { try { const st = jobs && jobs.state ? jobs.state().state : ''; return st === 'pickup' || st === 'drop' || st === 'chase'; } catch (e) { return false; } }, phase: () => { try { return jobs.state().state; } catch (e) { return null; } }, isRace: () => !!(race && race.state && race.state() !== 'idle'), clearance: (x, z) => clearanceAt(x, z), goal: (position) => { try { if (race?.state() === 'run') return race.guideToGate(position); return jobs && jobs.goal ? jobs.goal() : null; } catch (e) { return null; } } });
  turbo = createTurbo({ taxi, hud });
  meta = createMeta(jobs, taxi, { race: () => race, daily: () => daily, damage: () => eco.state().dmg, workshopRepair: () => eco.workshopRepair(), onOpen: () => hud.hideToastGroup('drive-tip'), onMainMenu: () => goMainMenu(), onClose: () => { if (metaFromLobby) { metaFromLobby = false; goLobby(); } }, onPlayChallenge: (id) => { if (chals && chals.start) chals.start(id); } });
  daily = createDaily({ jobs, eco, taxi, turbo, hud, onTap: () => (meta ? meta.open('challenges') : (chals && chals.open())) });
  // على الشاشات الضيقة الخريطة الكبيرة تغطّي البانل فبيقفل؛ على الواسعة بيفضلوا جانب لجانب
  const mapNarrow = () => (window.innerWidth || 0) < 600;
  /* b354: على الميني-ماب، هدف السباق (البوابة الجاية) بياخد مكان هدف المشوار —
     الميني-ماب بياخد هدفه من jobs.goal()، فبنمرّر نسخة بتغيّر goal وقت السباق بس. */
  const mapJobs = Object.assign({}, jobs, {
    goal: () => {
      try { if (race && race.state() !== 'idle' && race.nextGate) { const g = race.nextGate(); if (g) return g; } } catch (e) {}
      return jobs && jobs.goal ? jobs.goal() : null;
    }
  });
  /* b496 (المالك): أماكن ثابتة في العالم (مترو/مطاعم/فنادق/مستشفيات/جوامع/معالم) بلافتات على الرصيف */
  const pois = createPois(scene);
  /* b497 (المالك): مسلة فرعونية وزرع في نص ميدان التحرير */
  const midan = createMidan(scene);
  try { window.__ct4midan = midan; } catch (e) {}
  try { window.__ct4pois = pois; } catch (e) {}
  map = createMinimap({ taxi, jobs: mapJobs, eco, hud, pois, route: () => (race && race.circuitForMap ? race.circuitForMap() : null), onMainMenu: () => goMainMenu(), onOpen: (isBig) => {
    try {
      const narrow = !!(isBig && mapNarrow());
      if (hud && hud.setPaxLock) hud.setPaxLock(narrow);
      if (narrow && hud && hud.closePax) hud.closePax();
      if (isBig && hud && hud.hideToastGroup) { try { hud.hideToastGroup('drive-tip'); } catch (e) {} }
    } catch (e) {}
  } });
  try { window.__ct4map = map; } catch (e) {}
  screens = createScreens({
    /* b875: قايمة الإيقاف تعرف إنها جوّه سباق عشان تخفي «استعادة العربية». */
    inRace: () => !!(race && race.state && (race.state() === 'count' || race.state() === 'run')),
    onLangChange: () => {
      try { hud.refreshLang(); } catch (e) {}
      try { daily.refresh(); } catch (e) {}
      try { if (chals && chals.open && !document.getElementById('chals').hidden) chals.open(); } catch (e) {}
    },
    audio,
    controlsScheme: () => getControlsScheme(),
    onControlsScheme: (v) => setControlsScheme(v),
    qualities: Object.keys(PRESETS).map((k) => ({ k, label: PRESETS[k].label })),
    quality: () => qualityKey, onQuality: (k) => setQuality(k),
    time: () => timeKey, onTime: (k) => applyTime(k),
    build: () => BUILD,
    // «رجوع للبداية» = مشوار جديد كمان: إعادة نفس المشوار المستحيل مكانتش بتحل حاجة
    onReset: () => {
      /* b841 (مينا): «رجوع للبداية» جوّه السباق كان بيبدأ مشوار جديد فيلغي السباق
         (race.state = idle). جوّه السباق بقت استعادة بس. */
      const inRace = !!(race && race.state && race.state() !== 'idle');
      restoreCar();
      if (!inRace && jobs) jobs.start();
    },
    /* b869 (مينا): «ارجع للمسار» إنقاذ — بيرجّع المكان من غير ما يمسح الضرر. */
    onRescue: () => { try { if (rescue) rescue.rescue('manual'); } catch (e) {} },
    onMute: () => toggleMute(),
    onRadio: () => toggleRadioKey(),
    onStation: () => nextStationKey(),
    /* b1127: نفس مصدر اسم المحطة اللى بيغذّى الـHUD — عشان صف الوقفة يقول المحطة الحالية. */
    stationName: () => (fileRadioOn() ? (radio.state().title || '') : (audio ? audio.state().stationName : '')),
    /* b1142 (الإدارة): الزرار مكتوب عليه Showroom فلازم يفتح Showroom دايمًا — الورشة جوه المعرض. */
    onGarage: () => (screens && screens.close(), meta ? meta.open('showroom') : (garage && garage.open())),
    onChallenges: () => (screens && screens.close(), meta ? meta.open('challenges') : (chals && chals.open())),
    onTrials: () => (screens && screens.close(), chals && chals.open()),
    challengeActive: () => !!chals?.active(),
    onCancelChallenge: () => { if (chals?.stop()) hud?.toast(isEn() ? 'Challenge cancelled' : 'التحدي اتلغى', 2200, 'info'); },
    onRace: () => startRace(1),   /* b841 (مينا): ده كان بيبعت ٢ صريح — فتعديل الافتراضي في race.js ما كانش بيوصل. السباق بقى لفّة واحدة (٨ بوابات). */
    raceAttempts: () => (race && race.attemptsLabel ? race.attemptsLabel() : ''),
    onStory: startStoryMode,
    isBlocked: () => anyOverlay(),
    onLobby: () => goLobby(),
    onPauseChange: (isOpen) => {
      /* b858 (مينا): توست «المحاولات خلصت» كان بيفضل معلّق على القائمة الرئيسية. أي شاشة
         تتفتح بتشيل توست السقف. */
      if (isOpen) { try { hud && hud.hideToastGroup && hud.hideToastGroup('racecap'); } catch (e) {} }
      setZoomable(zoomMenuOpen(), true);   // فورًا مع فتح/قفل شاشة، ومفروض بالقوة مع كل انتقال
      // CrazyGames: الشاشات/الوقفة = توقف عن اللعب، والقفل = رجوع للعب
      if (isOpen) cgGameplayStop(); else cgGameplayStart();
    }
  });
  // اللوبي الخارجي: اختيار الوضع قبل اللعب، والرجوع ليه من جوه اللعب (من الوقفة أو لوحة التحكم)
  await stage(0.94, 'تجهيز القائمة…');
  lobby = createLobby({
    onScreen: (n) => { if (screens) screens.open(n); },
    screenOpen: () => !!(screens && screens.isOpen && screens.isOpen()),
    onMode: (m) => applyLobbyMode(m)
  });
  function applyLobbyMode(m) {
      if (m === 'ride') { if (jobs) jobs.startMission({kind:'ride'}); }
      // السباق بيبدأ بعد ما اللوبي يقفل: البدء الفوري كان بيتلغي في نفس الإطار ويرجع Free Roam
      else if (m === 'race') { setTimeout(() => startRace(1), 180); }
      // b762: تحدي الدريفت — ٦٠ ثانية نقط، من غير خصوم ومفيش فلوس
      else if (m === 'drift') { setTimeout(() => { if (race) race.start(1, 'drift', true); }, 180); }
      // b766: Elimination — ٣ لفّات، آخر واحد بيطلع
      else if (m === 'elim') { setTimeout(() => { if (race) race.start(3, 'elim', true); }, 180); }
      // b771: سباق بالراكب — الراكب معاك والتقييم من نعومة السواقة
      else if (m === 'pax') { setTimeout(() => { if (race) race.start(2, 'pax', true); }, 180); }
      else if (m === 'chals') { metaFromLobby = true; if (meta) meta.open('challenges'); }
      else if (m === 'daily') { metaFromLobby = true; if (meta) meta.open('daily'); }
      else if (m === 'garage') { metaFromLobby = true; if (meta) meta.open((eco && eco.state().dmg > 0) ? 'workshop' : 'showroom'); else if (garage) garage.open(); }
      else if (m === 'workshop') { metaFromLobby = true; if (meta) meta.open('workshop'); }
      else if (m === 'story') startStoryMode();
      else if (m === 'map') openBigMap();
      // 'play' = اقفل اللوبي وكمّل من مكانك
  }
  /* b379: النداء كان بـ{once:true} — يعني مرة واحدة في عمر الصفحة. أي وقفة من النظام
     (خروج من التطبيق/مكالمة/قفل شاشة) كانت بتسيب اللعبة صامتة للأبد. */
  const wakeAudio = () => { if (!audio) return; try { audio.start(); audio.resume && audio.resume(); } catch (e) {} };
  const bh = document.getElementById('bhorn');
  if (bh) bh.onclick = () => doHorn();
  addEventListener('pointerdown', wakeAudio);
  addEventListener('keydown', wakeAudio);

  /* b379: مفيش فحص واحد لصحة التخزين — على وضع التصفح الخاص أو متصفح فيسبوك/إنستجرام
     اللاعب بيلعب ساعة وكل حاجة بتضيع في صمت. */
  try {
    const probeK = 'ct4.probe', probeV = String(Date.now());
    localStorage.setItem(probeK, probeV);
    const okSave = localStorage.getItem(probeK) === probeV;
    localStorage.removeItem(probeK);
    if (!okSave && hud && hud.toast) hud.toast(isEn() ? 'Your browser is blocking saves — progress will not be kept' : 'المتصفح بيمنع الحفظ — تقدّمك مش هيتحفظ', 12000, 'danger');
  } catch (e) {
    if (hud && hud.toast) hud.toast(isEn() ? 'Your browser is blocking saves — progress will not be kept' : 'المتصفح بيمنع الحفظ — تقدّمك مش هيتحفظ', 12000, 'danger');
  }
  weather = makeWeather({ tod: TOD, apply: applyWeather, scene, camera: () => scene.activeCamera, count: q.key === 'mobile' ? 420 : 1300, road: () => (city && city.roadMat) });
  let wxHudAcc = 0;
  scene.onBeforeRenderObservable.add(() => {
    const dt = engine.getDeltaTime() / 1000;
    if (!isPaused()) upd('weather', () => weather.update(dt));   // b371: الطقس كان بيتحرك واللعبة واقفة
    wxHudAcc += dt;
    if (wxHudAcc > 0.5) { wxHudAcc = 0; if (hud) hud.setWeather(weather.state()); }
  });
  // الزوم لازم يتحدّث في نفس اللحظة اللي الشاشة بتفتح/تقفل فيها، مش الفريم اللي بعده —
  // أي حد بيقرا الميتا فورًا بعد فتح شاشة كان بيشوف حالة السواقة (مقفول) قبل التحديث.
  (function wireZoomObserver() {
    const ids = ['lobby', 'intro', 'panel', 'screen', 'chals', 'garage', 'dlg', 'race'];
    // كل انتقال شاشة بيثبّت حالة السواقة، مش بس التغيير.
    // وكمان: قايمة البداية (اللوبي/شاشة أول تشغيل) بتغطي الشاشة، فالـHUD كله يختفي تحتها.
    const sync = () => {
      setZoomable(zoomMenuOpen(), true);
      syncMenuClass = sync;   // b480: عشان modalTick يناديها كل فريم (شوف تحت)
      /* b469 (مينا): الشرط كان على #intro و#lobby بس، فقايمة الوقفة (#screen) والجراج
         (#garage) وشاشة الميتا (#metaRoot) كانوا بيسيبوا الـHUD ظاهر وراهم.
         #metaRoot بيظهر بـdisplay مش بـhidden، فبنفحص الاتنين. */
      let menu = false;
      for (const id of ['intro', 'lobby', 'screen', 'chals', 'garage', 'metaRoot']) {
        const el = document.getElementById(id);
        if (!el) continue;
        /* offsetParent بيبقى null للعناصر position:fixed — فبنعتمد على display بس */
        if (!el.hidden && getComputedStyle(el).display !== 'none') { menu = true; break; }
      }
      document.body.classList.toggle('inmenu', menu);
    };
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el && window.MutationObserver) {
        try { new MutationObserver(sync).observe(el, { attributes: true, attributeFilter: ['hidden'] }); } catch (e) {}
      }
    }
    sync();
  })();
  installErrorBar();   // b436: من أول تشغيل
  patchGLCounters();   // b439: عدّاد draw/tri الحقيقي للشيب — أي خطأ بعد كده بيبان على الشاشة
  /* b438: على الموبايل — إطفاء الـIBL وتحويل مواد الـGLB لـStandard بعد ما الموديلات
     تخلص تحميل (بيتعمل مرتين عشان الموديلات بتوصل متأخرة، والتاني مش بيأثر لو خلص). */
  if (isPhone()) {
    /* b1237 (الإدارة): الـIBL مبقاش بيتلغى على الموبايل — التاكسى بقى keepPBR،
       فمحتاج بيئة يعكسها. التكلفة بتقع على بكسل العربية بس لأن باقى المواد بقت
       StandardMaterial من simplifyMaterials. */
    try { if (scene.environmentTexture) scene.environmentTexture.level = 0.9; } catch (e) {}
    /* b438: مفيش تحسّس بالماوس على الميشات — اللعب كله من الكانفس والفيزيا،
       والـpicking كان بيكلّف شغل كل حركة إصبع. */
    try { scene.skipPointerMovePicking = true; } catch (e) {}
    setTimeout(() => { try { simplifyMaterials(); } catch (e) {} }, 2500);
    setTimeout(() => { try { simplifyMaterials(); } catch (e) {} }, 7000);
    /* b1239: بعد ١٠ ثوانى من اللعب — لو متوسط الفريم فوق ٣٣ مللى (أقل من ٣٠ فريم)
       نرجّع مواد العربية Standard تلقائيًا ونكمّل. اللاعب مش هيشوف تكسير. */
    setTimeout(() => {
      try {
        /* بنقيس على عدد فريمات مش على الساعة: أول ٦٠ فريم تسخين، وبعدهم ١٢٠ فريم
           هى اللى بتتحسب. على موبايل ٣٠ فريم ده ~٤ ثوانى، وعلى فريم بطيء بياخد
           اللى هو محتاجه بدل ما يقيس صفر. */
        let n = 0, sum = 0, warm = 0; const tStart = performance.now();
        const obs = scene.onBeforeRenderObservable.add(() => {
          const d = scene.getEngine().getDeltaTime();
          if (warm < 60) { warm++; return; }
          if (d > 0 && d < 500) { sum += d; n++; }
          if (n >= 120 || performance.now() - tStart > 25000) {
            scene.onBeforeRenderObservable.remove(obs);
            const avg = n ? sum / n : 0;
            const g = { avgMs: +avg.toFixed(1), samples: n, fps: +(n ? 1000 / avg : 0).toFixed(1), reverted: false };
            if (n >= 20 && avg > 33) { pbrGuardOff = true; try { simplifyMaterials(); } catch (e) {} g.reverted = true; }
            window.__ct4PbrGuard = g;
            try { console.log('[ct4] pbrGuard ' + JSON.stringify(g)); } catch (e) {}
          }
        });
      } catch (e) {}
    }, 3000);
  }
  /* b612 (المالك): بدل ما نلقط كل كوليدر داخل الشارع بالصدفة (blocks · fuel stations ·
     museum · أي معلم جاي)، بنعمل خطوة واحدة بعد بناء الخريطة: أي كوليدر ساكن مستطيل
     بيتداخل مع ممر شارع بيتشال ويتعمل مكانه كوليدر مقصوص على حدود الممر. */
  function clipAllStaticColliders() {
    const todo = [];
    try {
      world.forEachCollider((c) => {
        try {
          if (c.handle === groundColliderHandle) return;
          if (c.isSensor && c.isSensor()) return;
          const body = c.parent ? c.parent() : null;
          if (!body || !body.isFixed || !body.isFixed()) return;
          const sh = c.shape;
          if (!sh || !sh.halfExtents) return;
          const he = sh.halfExtents;
          if (!(he.x > 0) || he.x > 250 || he.z > 250) return;   // الأرض بس
          const t = c.translation();
          /* b614: القصّ كان بيعمل skip لأي كوليدر فوق ٦ م أو نص قطره أكبر من ٦٠ —
             فالمباني الكبيرة (المجمّع، المتحف) كانت بتفلت. بقى المعيار: الكوليدر
             بينزل للأرض ولا لأ (قاعدته تحت ٢.٥ م)؟ لو بينزل، بيتقصّ مهما كان كبير. */
          if (t.y - he.y > 2.5) return;
          const nm0 = colliderNames.get(c.handle) || '';
          if (/^(ground|map perimeter)$/i.test(nm0)) return;
          /* b1006 (مينا): أعمدة الإشارة وأعمدة النور واللوحات بتقع **جوه** مربّع التقاطع،
             فـclipToStreets بيرجّع null والكوليدر بيتشال — فالعربية بتعدّي من نص العمود.
             الأعمدة الرأسية الرفيعة مش عوائق مرور، مبتتقصّش ومبتتشالش. */
          if (/^(traffic light post|lamp post|sign post|street sign|poi pole)$/i.test(nm0) || (he.x <= 0.3 && he.z <= 0.3)) return;
          const x0 = t.x - he.x, x1 = t.x + he.x, z0 = t.z - he.z, z1 = t.z + he.z;
          const r = clipToStreets(x0, x1, z0, z1);
          if (!r) { todo.push({ c, t, he, drop: true }); return; }
          if (Math.abs(r[0] - x0) > 0.01 || Math.abs(r[1] - x1) > 0.01 || Math.abs(r[2] - z0) > 0.01 || Math.abs(r[3] - z1) > 0.01) todo.push({ c, t, he, r });
        } catch (e) {}
      });
    } catch (e) {}
    let n = 0;
    for (const f of todo) {
      const nm = colliderNames.get(f.c.handle);
      try { world.removeCollider(f.c, true); } catch (e) { continue; }
      n++;
      if (f.drop) continue;
      try {
        const [x0, x1, z0, z1] = f.r;
        const rb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation((x0 + x1) / 2, f.t.y, (z0 + z1) / 2));
        const nc = world.createCollider(RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, f.he.y, (z1 - z0) / 2), rb);
        if (nm) colliderNames.set(nc.handle, nm);
      } catch (e) {}
    }
    try { console.warn('[CLIP] static colliders clipped: ' + n); } catch (e) {}
    return n;
  }
  window.__ct4StreetClear = () => {
    const bad = [];
    try {
      world.forEachCollider((c) => {
        try {
          if (c.handle === groundColliderHandle) return;
          if (c.isSensor && c.isSensor()) return;
          const body = c.parent ? c.parent() : null;
          if (!body || !body.isFixed || !body.isFixed()) return;
          const sh = c.shape; if (!sh || !sh.halfExtents) return;
          const he = sh.halfExtents; if (!(he.x > 0) || he.x > 250 || he.z > 250) return;
          const t = c.translation();
          if (t.y - he.y > 2.5) return;
          const nm0 = colliderNames.get(c.handle) || '';
          if (/^(ground|map perimeter)$/i.test(nm0)) return;
          for (const st of STREETS) {
            const half = st.w / 2 - 0.2;
            const a = st.c - half, c2 = st.c + half;
            const inX = st.axis === 'z' ? (t.x + he.x > a && t.x - he.x < c2) : true;
            const inZ = st.axis === 'x' ? (t.z + he.z > a && t.z - he.z < c2) : true;
            if (inX && inZ) { bad.push({ name: colliderNames.get(c.handle) || 'unlabelled', x: +t.x.toFixed(1), z: +t.z.toFixed(1), street: st.ar }); break; }
          }
        } catch (e) {}
      });
    } catch (e) {}
    return bad.slice(0, 20);
  };
  clipAllStaticColliders();
  /* b890 (مينا): كانت فيه حيطة **مجهولة** (٠٫٥×١٫٢×٢٤ م) واقفة في نص الشارع عند
     (370.6,−144) بتزنق العربية ٢٠ ثانية. أي كولايدر ثابت **من غير اسم** ومركزه جوه
     الشارع = عائق مش المفروض يكون موجود — بيتشال مع تسجيله. */
  function clearUnnamedStreetColliders() {
    const kill = [];
    try {
      world.forEachCollider((c) => {
        try {
          if (c.handle === groundColliderHandle) return;
          if (c.isSensor && c.isSensor()) return;
          const sh = c.shape; if (!sh || !sh.halfExtents) return;
          const he = sh.halfExtents; if (!(he.x > 0) || he.x > 250 || he.z > 250) return;
          const t = c.translation();
          if (t.y - he.y > 2.5) return;
          if (colliderNames.get(c.handle)) return;      // المتعلّم مش بنلمسه
          /* الحيطة دي رقيقة وطويلة (٠٫٢٥ نصف سُمك · ١٢٫١٥ نصف طول). عربيات المرور/الركن
             سُمكها ~٠٫٩ وطولها ~٢، فالشروط دي بتمنع إننا نلمس أي عربية — بنشيل حيطة بس. */
          const thin = Math.min(he.x, he.z) <= 0.45, long = Math.max(he.x, he.z) >= 6;
          if (!(thin && long)) return;
          /* بنشيل اللي واقف **على خط السباق** بس (٦ م من أي نقطة على الحلبة) — أضيق نطاق
             ممكن، ومش بيمس أي حاجة في المدينة بره الحلبة. */
          /* شرط ضيّق: **مجهول** + رقيق (≤٠٫٤٥) + طويل (≥٦) + قاعدته على الأرض.
             أي عربية أو مبنى متعلّم مش داخل. الحيطة اللي زنقت مينا (٠٫٢٥×١٢٫١٥) داخل. */
          kill.push({ c, x: +t.x.toFixed(1), z: +t.z.toFixed(1) });
        } catch (e) {}
      });
    } catch (e) {}
    for (const k of kill) { try { world.removeCollider(k.c, true); } catch (e) {} }
    try { console.warn('[STREETCLEAR] removed ' + kill.length + ' unnamed street colliders ' + JSON.stringify(kill.slice(0, 6))); } catch (e) {}
    return kill.length;
  }
  clearUnnamedStreetColliders();
  try { window.__ct4ClearStreetColliders = clearUnnamedStreetColliders; } catch (e) {}

  /* b630 (المالك/كلود): تجميد مصفوفة العالم لكل ميش ساكن — بيشيل حساب world matrix كل
     فريم من الـCPU. مابيلمسش المشية ولا المرور: اللي بيتحرك مستثنى بالاسم. */
  function freezeStaticMeshes() {
    const skip = /^(pTor|pTorLo|pHips|pNeck|pHead|pHeadLo|pHair|pUp|pFoL|pFoR|pHaL|pHaR|pThL|pThR|pShL|pShR|pFtL|pFtR|pSoL|pSoR|pProxy|pBlob|traffic|taxi|chase|gate|ring|pin|arrow|marker|jobRing|jobPin|wheel|steer)/i;
    let n = 0, skipped = 0;
    try {
      for (const m of scene.meshes) {
        try {
          if (!m || m.isWorldMatrixFrozen) continue;
          if (skip.test(m.name || '')) { skipped++; continue; }
          /* b981 (الإدارة/مينا): القائمة بالاسم بتفلت أي ميش جديد اسمه مش فيها — وده اللي
             خلّى headlamp_merged/indicator_merged/sign-face_merged يتجمّدوا في نقطة السبوّن
             (مفيهمش كلمة taxi). القرار بقى من **الأب**: أي ميش تحت عربية/مرور/كاميرا
             مايتجمّدش، مهما كان اسمه. */
          {
            let p = m.parent, guard = 0, dyn = false;
            while (p && guard++ < 10) {
              const pn = p.name || '';
              if (/^(taxiRoot|taxi|traffic|carRoot|chase|cameraRoot)/i.test(pn)) { dyn = true; break; }
              p = p.parent;
            }
            if (dyn) { skipped++; continue; }
          }
          if (m.instances && m.instances.length) { skipped++; continue; }
          /* b807: نسخ المشاة (InstancedMesh) أسماؤها i_<part>_<n> ومش بتطابق الـskip فوق،
             ومعندهاش m.instances — فكانت بتتجمّد هى كمان، وموقعها المرسوم يثبت. */
          if (m.sourceMesh || /^i_/.test(m.name || '')) { skipped++; continue; }
          if (m.thinInstanceCount) { skipped++; continue; }
          m.freezeWorldMatrix();
          /* b985 (الإدارة): الميش الساكن مش محتاج يعيد حساب bounding info كل فريم —
             توفير CPU صافي، ومش بيلمس المشاة (اللي بيتخطّاهم الشرط فوق). */
          try { m.doNotSyncBoundingInfo = true; } catch (e2) {}
          n++;
        } catch (e) {}
      }
    } catch (e) {}
    try { console.warn('[FREEZE] frozen=' + n + ' skipped=' + skipped); } catch (e) {}
    return n;
  }

  /* b613: بعض المعالم (المتحف وغيره) بتتبني بعد ما اللوب يبدأ — بنعيد نفس الخطوة بعد
     ٣ ث و١٠ ث عشان تلحق أي كوليدر ساكن اتأخر. */
  /* ?nofreeze=1 للفحص: نفس البناء من غير تجميد — A/B نضيف */
  if (QP.get('nofreeze') !== '1') setTimeout(() => { try { freezeStaticMeshes(); } catch (e) {} }, 1500);
  /* b985 (الإدارة): **تسخين الشيدرز** — التقطيع أول ما اللاعب يبدأ يسوق سببه تجميع شيدر
     لكل تركيبة (مادة × إضاءة × ظل) أول مرة تظهر على الشاشة. بنجمّعها كلها هنا على شاشة
     التحميل بدل وش اللاعب. ?warm=0 يرجّعه للسلوك القديم. */
  try {
    if (QP.get('warm') !== '0') setTimeout(() => {
      try {
        let n = 0;
        const seen = new Set();
        for (const m of scene.materials) {
          try {
            if (!m || seen.has(m)) continue;
            seen.add(m);
            const mesh = scene.meshes.find((x) => x && x.material === m && x.isEnabled && x.getTotalVertices && x.getTotalVertices() > 0);
            if (!mesh) continue;
            n++;
            const pr = m.forceCompilationAsync ? m.forceCompilationAsync(mesh) : m.forceCompilation(mesh);
            if (pr && pr.catch) pr.catch(() => {});
          } catch (e2) {}
        }
        try { window.__ct4Warm = n; } catch (e2) {}
        try { console.warn('[WARM] materials queued=' + n); } catch (e2) {}
      } catch (e) {}
    }, 4000);
  } catch (e) {}
  setTimeout(() => { try { clipAllStaticColliders(); } catch (e) {} }, 3000);
  setTimeout(() => { try { clipAllStaticColliders(); } catch (e) {} }, 10000);
  setTimeout(() => { try { clipAllStaticColliders(); } catch (e) {} }, 20000);
  engine.runRenderLoop(loop);
  /* b342: تحميل قائمة تراكات الراديو **بعد** أول فريم وبوقت الفراغ — مش قبل ظهور العربية.
     مفيش ملفات صوت في الـbuild، فالحمل الحقيقي دلوقتي = طلب JSON صغير واحد. */
  try {
    const kick = () => { try { radio.load(); } catch (e) {} };
    if (window.requestIdleCallback) requestIdleCallback(kick, { timeout: 3000 }); else setTimeout(kick, 2000);
  } catch (e) {}
  /* b543: مفيش موديلات GLB — المشاة بقوا جسم آدمي مبني من أجزاء (InstancedMesh).
     setActorCount بقى no-op، فمفيش طلب ملف مش موجود على كل تحميل. */
  // CrazyGames SDK: لو مش موجود (موقعنا) كل حاجة no-op — اللعبة بتكمل عادي
  initCg({
    muteAudio: () => { try { if (audio) audio.setMute(true); } catch (e) {} },
    unmuteAudio: () => { try { if (audio) audio.setMute(false); } catch (e) {} },
    pauseGame: () => { qaPaused = true; },
    resumeGame: () => { qaPaused = false; }
  }).then((ok) => {
    /* b389: بعد ما الـSDK يبقى جاهز — نلف الحفظ ونرفع أي حفظ محلي قديم مرة واحدة. */
    try { installSaveBridge(); if (ok) migrateLocalToCloud(); } catch (e) {}
    if (ok) { cgLoadingStop(); cgGameplayStart(); }
    /* b379: فشل SDK المنصة كان بيتبلع — اللعبة تشتغل من غير إعلانات ولا gameplayStart
       ولا حفظ سحابي ومحدش يعرف. */
    else { try { console.warn('[ct4] CrazyGames SDK not available — ads/gameplayStart/cloud save are off'); } catch (e) {} }
  }).catch((e) => { try { console.warn('[ct4] initCg failed: ' + (e && e.message ? e.message : e)); } catch (e2) {} });
  /* b640: أي كارت/ديالوج في #dlg لازم يقف فوق أزرار التحكم — بنحط ارتفاعها في متغير CSS. */
  const syncCtrlH = () => { try {
    const c = document.querySelector('#controls'); const r = c ? c.getBoundingClientRect() : null;
    /* المسافة من آخر الشاشة لحد فوق بلوك التحكم + 8 مسافة أمان — مش ارتفاعه بس،
       لأن تحته هامش وسيف-إيريا (بلوك 162 بيسيب 28 تحته). */
    const h = (r && r.height > 8) ? Math.round(window.innerHeight - r.top) + 8 : 0;
    document.documentElement.style.setProperty('--ct4-ctrlh', h + 'px');
  } catch (e) {} };
  syncCtrlH(); setTimeout(syncCtrlH, 800); setTimeout(syncCtrlH, 2500);
  addEventListener('resize', () => { syncCtrlH(); engine.resize(); if (cam) { cam.fov = fovForViewport(engine); if (FEEL) { try { cam.fovMode = 1; } catch (e) {} } } });
  // Only the QA bundle, loaded with qa=1, receives access to engine/game objects.
  if (__CT4_QA_BUILD__ && QA_REQUESTED) {
    initQA({
      engine, scene, city, taxi, jobs, eco, hud, loop, input, rescue, turbo, map, audio, peds, traffic, trafficMod: traffic, streets: STREETS, area: AREA,
      garage, chals, story, race, screens,
      setQuality: (k) => setQuality(k),
      isPaused: isPaused,
      setPaused: (v) => { qaPaused = !!v; },
      perf,
      setSkipRender: (v) => { qaSkipRender = !!v; },
      isSkipRender: () => qaSkipRender
    }, {test:true});
  }
  // الزباين بيتولّدوا هنا، بعد ما المدينة اتبنت وقبل ما اللاعب يدخل — مش بعد الدخول
  try { if (jobs.warm) jobs.warm(); } catch (e) { try { console.warn('warm failed', e && e.message); } catch (e2) {} }
  startI18n();
  // صفحة الديف بس: رقم البناء ظاهر على شاشة البداية — عشان محدش يقيس بناء قديم من كاش
  try {
    if (/\/dev\.html$/.test(location.pathname)) {
      const card = document.querySelector('#intro .icard');
      if (card && !document.getElementById('buildTag')) {
        const tag = document.createElement('div');
        tag.id = 'buildTag';
        tag.textContent = 'DEV · ' + BUILD;
        tag.style.cssText = 'position:absolute;top:10px;right:10px;font:800 11px system-ui,Tahoma;color:#ffd166;background:rgba(40,30,0,.6);border:1px solid rgba(255,209,102,.45);border-radius:999px;padding:3px 9px;z-index:2';
        card.style.position = 'relative';
        card.appendChild(tag);
      }
    }
  } catch (e) {}
  // The HTML owns the button from first paint; the engine takes over translation once loaded.
  document.addEventListener('ct4:lang', () => {
    window.ct4PaintIntroLanguage?.();
    // الـHUD بيتحدّث من حلقة اللعب، والحلقة واقفة طول ما القايمة مفتوحة — فتبديل اللغة
    // من Settings كان يسيب اللافتة واسم الشارع والعداد بلغة قديمة لحد إعادة التشغيل.
    try { hud && hud.refreshLang && hud.refreshLang(); } catch (e) {}
    try { jobs && jobs.update && jobs.update(0); } catch (e) {}
  });
  window.ct4PaintIntroLanguage?.();
  /* b942 (الإدارة): مبنستناش موديل التاكسي الحقيقي قبل أول فريم — ٦٠٠ كيلو على 3G
     كانت بتأخّر اللعب. اللاعب بيشوف التاكسي المبدئي (موديل اللعبة المرسوم، مش صندوق)
     وأول ما الموديل يوصل بيتحول مكانه. */
  /* b947 (الإدارة): لو موديل التاكسي فشل بعد محاولتين، لازم يبان للمستخدم — مش صندوق
     أبيض ساكت للأبد. بنسجّل الخطأ للـQA وبنطلع تنبيه واضح مرة واحدة. */
  /* b953: تسجيل اللي بيعمل ظل (تاكسي/عربيات/مشاة) + تحريك خريطة الظل مع اللاعب */
  if (SHADOWS_ON && shadowGen) {
    const addCasters = () => {
      try {
        let n = 0;
        const push = (mesh) => { try { if (mesh && mesh.getTotalVertices && mesh.getTotalVertices() > 0) { shadowGen.addShadowCaster(mesh, false); n++; } } catch (e) {} };
        /* b1098 (الإدارة): باس الظل كان ١٫١٤ مليون مثلث (٥٤٪ من الفريم) لأن كل
           الـcasters بيترسموا كل فريم، ومربّع الظل ±٤٢م بس. بقى:
             • عربية اللاعب + المرور + معالم المدينة — دايماً
             • الواجهات: الأنواع اللى ليها نسخة جوّه ٧٠م من العربية بس
             • المبانى الإجرائية (arch_) خارجة خالص — مئات النسخ × آلاف المثلثات
           الهدف: من ١٫١٤ مليون لـ~٣٠٠ ألف. */
        const px = taxi && taxi.root ? taxi.root.position.x : 0;
        const pz = taxi && taxi.root ? taxi.root.position.z : 0;
        /* b1099 (الإدارة): هيستيريسيس — النوع بيدخل عند ٦٥م وبيخرج عند ٧٥م،
           فمفيش ظل بيظهر ويختفى عند حد واحد وإنت سايق. */
        const near = window.__ct4FacadeAt || {};
        const IN2 = 65 * 65, OUT2 = 75 * 75;
        window.__ct4ShadowTypes = window.__ct4ShadowTypes || new Set();
        const nearTypes = window.__ct4ShadowTypes;
        for (const t in near) {
          const arr = near[t] || [];
          let dmin = Infinity;
          for (let i = 0; i < arr.length; i++) {
            const dx = arr[i][0] - px, dz = arr[i][1] - pz;
            const d2 = dx * dx + dz * dz;
            if (d2 < dmin) dmin = d2;
          }
          const inSet = nearTypes.has(t);
          if (!inSet && dmin <= IN2) nearTypes.add(t);
          else if (inSet && dmin > OUT2) nearTypes.delete(t);
        }
        for (const m of scene.meshes) {
          const nm = m && m.name || '';
          if (/taxiGLB|trafficGLB|trafficCar|taxi-lower|taxi-stripe/i.test(nm)) { push(m); continue; }
          const fm = /^(facade_[0-9]+b?)_/.exec(nm);
          if (fm) { if (nearTypes.has(fm[1])) push(m); continue; }
          if (/^(musBody|portico|mog|island|poles?$)/i.test(nm)) push(m);
        }
        /* b1070 (الإدارة): عربية اللاعب بتتبدّل بموديل الـGLB بعد التحميل، فالميشات
           اللى اتحطت caster وقت الإنشاء بتتشال. بنضيف ميشات العربية الحالية كل مرة. */
        try { if (taxi && taxi.meshes) for (const m of taxi.meshes) push(m); } catch (e) {}
        /* b1069 (الإدارة): Babylon بيحذّر ٢٨ مرة «Setting receiveShadows on an
           instanced mesh has no effect» — لأن الاستقبال لازم يتحط على الميش
           الأصلى قبل النسخ. بنحطه على المصدر، وبنأكد على أرضية المدينة. */
        try {
          for (const m of scene.meshes) {
            try {
              if (m && m.getClassName && m.getClassName() === 'InstancedMesh' && m.sourceMesh) m.sourceMesh.receiveShadows = true;
            } catch (e) {}
          }
          if (city && city.staticMeshes) for (const m of city.staticMeshes) { try { m.receiveShadows = true; } catch (e) {} }
          for (const mm of scene.materials) {
            try {
              if (mm && mm.unfreeze) mm.unfreeze();     // b1071: المادة المتجمدة مش بتعيد كومبايل
              if (mm && mm.markAsDirty) mm.markAsDirty(1);
            } catch (e) {}
          }
        } catch (e) {}
        return n;
      } catch (e) { return 0; }
    };
    for (const ms of [2500, 5000, 8000, 12000, 18000]) setTimeout(() => { try { addCasters(); } catch (e) {} }, ms);
    /* b1098: إعادة بناء قايمة الـcasters كل نص ثانية — العربية بتتحرك ف الأنواع
       القريبة بتتغيّر. بنصفّر الـrenderList الأول فمفيش تكرار. */
    try {
      setInterval(() => {
        try {
          const sm = shadowGen && shadowGen.getShadowMap ? shadowGen.getShadowMap() : null;
          if (!sm || !sm.renderList) return;
          sm.renderList.length = 0;
          addCasters();
        } catch (e) {}
      }, 500);
    } catch (e) {}
    try {
      scene.onBeforeRenderObservable.add(() => {
        try {
          if (!shadowGen || !taxi || !taxi.root) return;
          /* b1082: النور بيتقعد على مسافة ١٢٠م **فوق** فى اتجاه الشمس من العربية
             (مش ٤٥م فوقها رأسياً) — كده الكاميرا بتشوف الأرض والمبانى كلها. */
          const p = taxi.root.position;
          const d = sun.direction;
          sun.position.set(p.x - d.x * 120, -d.y * 120, p.z - d.z * 120);
        } catch (e) {}
      });
    } catch (e) {}
  }
  /* b949: الانعكاسات على مواد العربيات — بعد وصول التاكسي وبعد موديلات المرور */
  try { for (const ms of [1200, 3000, 6000, 9000, 14000, 20000]) setTimeout(() => { try { carEnvPass(); } catch (e) {} }, ms); } catch (e) {}
  try { window.__ct4ModelSwapAt = null; window.__ct4ModelError = null; if (taxi && taxi.modelReady) taxi.modelReady.then((ok) => {
    if (ok) { try { window.__ct4ModelSwapAt = Math.round(performance.now()); } catch (e) {} return; }
    try { window.__ct4ModelError = { at: Math.round(performance.now()), message: String((taxi && taxi.modelError) || 'model unavailable') }; } catch (e) {}
    /* b947: تنبيه ثابت (مش توست) — التوست بيتشال لو المقدمة/الكارت مفتوح، والمطلوب
       إن الفشل يبان أكيد. شريط صغير فوق، بيفضل لحد ما الصفحة تتحدّث. */
    const showFail = () => {
      try {
        if (document.getElementById('ct4modelwarn')) return;
        const d = document.createElement('div');
        d.id = 'ct4modelwarn';
        d.textContent = isEn() ? 'The taxi model failed to load — reload to try again' : 'موديل العربية مش بيتحمّل — اعمل تحديث للصفحة';
        d.style.cssText = 'position:fixed;left:8px;right:8px;top:8px;z-index:10000;background:#7f1d1d;color:#fff;'
          + 'font:600 14px/1.45 system-ui,-apple-system,sans-serif;padding:10px 12px;border-radius:12px;'
          + 'text-align:center;box-shadow:0 6px 20px rgba(0,0,0,.45);direction:inherit;pointer-events:none';
        document.body.appendChild(d);
      } catch (e) {}
    };
    setTimeout(showFail, 600);
  }); } catch (e) {}
  /* b946 (الأداء): ٣٢٦ مادة في المشهد، كتير منها نسخ متطابقة (نفس اللون بدون تكستشر)
     بتتخلق لكل نوع مبنى/بروب. بندمج المتطابق منها في مادة واحدة ونعيد استخدامها —
     ده بيقلل خلق المواد وشغل الـGPU والـGC. ممنوع لمس أي مادة ليها وظيفة في اللعب. */
  try {
    const KEY = (mm) => {
      try {
        if (!mm || mm.getClassName() !== 'StandardMaterial') return null;
        if (mm.diffuseTexture || mm.emissiveTexture || mm.opacityTexture || mm.bumpTexture || mm.reflectionTexture) return null;
        const n = String(mm.name || '');
        if (/taxi|glass|brake|head|tail|lamp|rival|race|hero|police|sign|plate/i.test(n)) return null;
        const c = (v) => (v && v.toHexString) ? v.toHexString() : '';
        return [c(mm.diffuseColor), c(mm.emissiveColor), c(mm.specularColor), (+mm.specularPower || 0).toFixed(2),
          (+mm.alpha).toFixed(3), mm.backFaceCulling ? 1 : 0, mm.disableLighting ? 1 : 0, mm.wireframe ? 1 : 0].join('|');
      } catch (e) { return null; }
    };
    const canon = new Map();
    const drop = [];
    for (const mm of scene.materials.slice()) {
      const k = KEY(mm);
      if (!k) continue;
      if (!canon.has(k)) { canon.set(k, mm); continue; }
      drop.push([mm, canon.get(k)]);
    }
    let moved = 0;
    for (const [from, to] of drop) {
      for (const me of scene.meshes) if (me && me.material === from) { me.material = to; moved++; }
      try { if (!scene.meshes.some((x) => x && x.material === from)) from.dispose(); } catch (e) {}
    }
    try { window.__ct4MatDedupe = { before: 326, merged: drop.length, movedMeshes: moved, after: scene.materials.length }; } catch (e) {}
  } catch (e) {}
  try {
    scene.blockMaterialDirtyMechanism = false;
    scene.markAllMaterialsAsDirty(15);   // MATERIAL_AllDirtyFlag
  } catch (e) {}
  window.ct4BootPhase?.('ready');
  window.__ct4Ready = true;
  try { window.__ct4ReadyAt = performance.now(); } catch (e) {}
  /* b939: زمن البوت الكامل من أول طلب لحد الجاهزية — عشان نقيس الفرق بالأرقام */
  try { if (window.__ct4Boot) window.__ct4Boot.bootMs = Math.round(performance.now()); } catch (e) {}   /* b461: علامة إن التحميل خلص — context lost بعدها مش خطأ تحميل */
  /* b576 (مينا): الشريط كان بيقف على ٥٩٪ والشاشة تتشال وهو ناقص. بقى بيكمّل لـ١٠٠٪
     مع «جاهز!» ويستنى ٤٥٠ مللي قبل ما الغلاف يختفي. */
  stopBootTicker();
  progress(1, t('جاهز!'));
  await new Promise((r) => setTimeout(r, 450));
  /* b574: غلاف التحميل كان بيفضل فوق اللوبي بعد ما اللعبة تجهز (z-index 999 من بوابة
     «ابدأ»). بيتشال هنا — الشاشة البيضا/الغلاف العالق ممنوعين. */
  try { const bo = document.getElementById('boot'); if (bo) { bo.style.display = 'none'; bo.style.zIndex = ''; bo.style.pointerEvents = ''; } } catch (e) {}
  /* b593: لو الصفحة جاية من باندل اللوبي (?split=1)، اللاعب اختار وضعه خلاص — بننفّذه
     بدل ما نفتح لوبي تاني فوقه. */
  if (window.__ct4FromMenu) {
    const m = window.__ct4Mode || 'play';
    try { if (lobby) lobby.close(); } catch (e) {}
    try { applyLobbyMode(m); } catch (e) {}
  } else if(lobby&&!QA_REQUESTED)lobby.open();
  /* b305: «ابدأ» في شاشة الشرح لازم تدخّل المدينة على طول — كانت بتخفي الشرح بس
     وترجع اللاعب للقائمة الرئيسية (مينا شافتها ٣ مرات على بروفايل نضيف).
     زرار الشرح موجود قبل الباندل، فبيسيب علم على window واللوبي بينفذه أول ما يجهز. */
  window.__ct4StartCity = () => { try { if (lobby) lobby.close(); } catch (e) {} };
  /* b914: جاي من اللوبي الخفيف وضغط «الإعدادات/التحكم/عن اللعبة» — الشاشة بتتفتح هنا
     لأنها محتاجة اختيارات اللعبة اللي مش موجودة في الباندل الخفيف. */
  try { if (window.__ct4PendingScreen) { const _ps = window.__ct4PendingScreen; window.__ct4PendingScreen = null; if (screens) screens.open(_ps); } } catch (e) {}
  if (window.__ct4IntroGo) { window.__ct4IntroGo = false; window.__ct4StartCity(); }

  /* b307: في وضع الإيماءات اللاعب مش عارف إن الشاشة بتسوق — التلميح نفسه بيقولها.
     (كان في تلميح تاني بيظهر في نفس اللحظة وبيتكتب فوقه، فبقى تلميح واحد صح.) */
  const driveTip = () => {
    /* b932 (الإدارة): التلميح ده بياخد شريط فوق، وتلميح «دوس ▼ للرجوع» كان بيطلع
       فوقه في نفس اللحظة فالاتنين ياخدوا نص الشاشة. بنسجّل نافذة ظهوره. */
    try { window.__ct4DriveTipUntil = performance.now() + 5200; } catch (e) {}
    const padTip = isEn() ? 'Tap ◀ ▶ to steer · «Handbrake» to drift' : 'دوس ◀ ▶ للدريكسيون · «فرامل يد» للدريفت';
    const gesTip = isEn() ? 'Press to drive · drag left/right to steer · down to brake' : 'دوس على الشاشة للسواقة · اسحب شمال/يمين للتوجيه · لتحت للفرامل';
    const touchTip = getControlsScheme() === 'gestures' ? gesTip : padTip;
    hud.hint('drive', isPhone() ? touchTip : (isEn() ? 'Arrow keys or WASD to drive · Handbrake to drift · ? for controls' : 'الأسهم أو WASD للسواقة · «فرامل يد» للدريفت · «؟» للاختصارات'), 5200, 'drive-tip');
  };
  const intro = document.getElementById('intro');
  if (intro && !intro.hidden) document.getElementById('istart')?.addEventListener('click', driveTip, { once: true });
  else driveTip();
  // قياس حقيقي بالثانية الحقيقية (مش وقت المحاكاة): 0→100 كم/س على الحلقة الفعلية
  if (QA_REQUESTED && new URLSearchParams(location.search).has('acclive')) {
    const N = Number(new URLSearchParams(location.search).get('acclive')) || 100;
    setTimeout(() => {
      const t0 = performance.now(); let done = false; let n = 0; let lastT = t0;
      const tick = () => {
        n++;
        const kmh = Math.abs(taxi.speed) * 3.6;
        const nowT = performance.now();
        if (!done && kmh >= N) {
          done = true;
          const wall = (nowT - t0) / 1000;
          document.title = 'ACC ' + N + 'kmh ' + wall.toFixed(2) + 's frames ' + n + ' avgdt ' + Math.round((nowT - t0) / n);
          return;
        }
        if (!done && nowT - t0 < 90000) requestAnimationFrame(tick);
      };
      const g = setInterval(() => { try { input.keys.up = true; } catch (e) {} }, 60);
      setTimeout(() => clearInterval(g), 95000);
      tick();
    }, 2500);
  }
  // اختبار سالب: حدث ضياع كونتكست وهمي — المفروض الشاشة متظهرش لأن isContextLost=false
  if (QA_REQUESTED && new URLSearchParams(location.search).has('lostfake')) {
    setTimeout(() => { try { dispatchEvent(new Event('webglcontextlost')); } catch (e) {} }, 2200);
  }
  if (QA_REQUESTED && new URLSearchParams(location.search).has('hint')) setTimeout(() => hud.toast('تلميح تجريبي — ده شكل التلميح في اللعب', 60000), 900);
  if (QA_REQUESTED && new URLSearchParams(location.search).has('warntest')) { setTimeout(() => hud.toast('تحذير تجريبي — البنزين بيقل، قرّب من محطة', 60000, 'warn'), 900); setTimeout(() => hud.toast('مخالفة لجنة! -150 ج.م', 60000, 'danger'), 1400); }
  // رقم البيلد في عنوان التاب: أسرع طريقة يعرف بيها المختبر إنه على البناء الصح
  // رقم البيلد في العنوان على مسار الفحص بس؛ اللاعب بيشوف اسم اللعبة
  // رقم البيلد مكانه ?qa=1 أو شريط الديباج — اللاعب مش المفروض يشوفه في عنوان التاب
  try { document.title = isEn() ? 'Cairo Taxi' : 'تاكسي القاهرة 4.0'; } catch (e) {}
  setTimeout(() => { bootEl.style.opacity = '0'; setTimeout(() => { bootEl.style.display = 'none'; }, 600); }, 250);
  const vehicles = [taxi];
  // أرض اختبار مستوية (لوضع الفحص بس): مربع مستوى 0 بعيد عن المدينة،
  // عشان قياس الثبات على 80 يبقى على أسفلت مستوي مش على ارتفاع الميدان.
  /* b662: قارئ حالة للقراءة فقط — شغال في نسخة اللعب العادية من غير ?qa. */
  const peekFn = () => {
    try {
      const t = (jobs && jobs.state) ? jobs.state() : null;
      const r = (race && race.infoForQA) ? race.infoForQA() : null;
      const e = (eco && eco.state) ? eco.state() : null;
      return { build: BUILD, money: (jobs && jobs.money) ? jobs.money() : null,
        trip: t ? { state: t.state, kind: t.kind, fare: t.fare, meters: t.meters, paid: t.paid, trips: t.trips, leg: t.leg, legs: t.legs } : null,
        race: r ? { state: r.state, lap: r.lap, laps: r.laps, gate: r.gate, gates: r.gates, elapsed: r.elapsed, position: r.position, racers: r.racers } : null,
        eco: e ? { fuel: Math.round(e.fuel), dmg: Math.round((e.dmg || 0) * 100) } : null,
        /* b1213 (الإدارة/مينا): العجل — قراءة رقم بدل تخمين من الفريمات. */
        /* b1216 (الإدارة/مينا): `wheelRad` بقى يقرا **العجل اللى اللاعب شايفه**.
           `wheelRotation` بتاعة Rapier مجمّدة فى البيلد ده (قِسنا: على ١٠٠ كم/س لسه
           [٠٫٠١٨, ٠٫٠١٨, ٠٫٠٣٢, ٠٫٠٣٢])، فكان أى حد يقيس بيشوف صفر ويظن العجل واقف.
           الرقم الخام لسه موجود فى `wheelRadPhys`. */
        wheelRad: (() => { try { return taxi && taxi.glbWheelAngle != null ? +(+taxi.glbWheelAngle).toFixed(3) : (taxi && taxi.vc ? +(+taxi.vc.wheelRotation(0)).toFixed(3) : null); } catch (e) { return null; } })(),
        wheelRadPhys: (() => { try { return taxi && taxi.vc ? +(+taxi.vc.wheelRotation(0)).toFixed(3) : null; } catch (e) { return null; } })(),
        wheelVis: (() => { try { return taxi && taxi.glbWheelAngle != null ? +(+taxi.glbWheelAngle).toFixed(3) : null; } catch (e) { return null; } })(),
        wheelCount: (() => { try { return taxi && taxi.glbWheels ? taxi.glbWheels.length : 0; } catch (e) { return 0; } })(),
        /* b1215 (الإدارة): محور العجل واتجاهه + قوة التعليق — الإدارة طلبتهم صريح
           عشان نعرف ليه Rapier شايف العجل واقف. لو الـgetter مش موجود بيرجع null
           بدل ما يرمى. */
        wheelAxes: (() => { try {
          if (!taxi || !taxi.vc) return null;
          const f = (i, fn) => { try { const v = taxi.vc[fn] ? taxi.vc[fn](i) : null; return v ? [+(+v.x).toFixed(3), +(+v.y).toFixed(3), +(+v.z).toFixed(3)] : null; } catch (e) { return null; } };
          return [0, 1, 2, 3].map((i) => ({ i, axle: f(i, 'wheelAxleCs') || f(i, 'wheelAxle'), dir: f(i, 'wheelDirectionCs') || f(i, 'wheelDirection'), sus: (() => { try { return +(+taxi.vc.wheelSuspensionForce(i)).toFixed(0); } catch (e) { return null; } })(), len: (() => { try { return +(+taxi.vc.wheelSuspensionLength(i)).toFixed(3); } catch (e) { return null; } })() }));
        } catch (e) { return null; } })(),
        wheelR: (() => { try { return taxi && taxi.glbWheels && taxi.glbWheels[0] ? +taxi.glbWheels[0].r.toFixed(3) : null; } catch (e) { return null; } })(),
        wheelRps: (() => { try {
          const now = performance.now();
          /* b1216: من العجل البصرى — الرقم ده اللى بيوصف اللى اللاعب شايفه */
          const cur = (taxi.glbWheelAngle != null) ? taxi.glbWheelAngle : (taxi.vc.wheelRotation(0) || 0);
          const dtp = Math.max(1e-3, (now - (taxi._wrAt || now - 16)) / 1000);
          const prev = (taxi._wrPrev == null) ? cur : taxi._wrPrev;
          taxi._wrAt = now; taxi._wrPrev = cur;
          return +((cur - prev) / dtp).toFixed(2);
        } catch (e) { return null; } })(),
        goal: (() => { try {
          const inRace = !!(race && race.state && race.state() !== 'idle' && race.nextGate);
          const g = inRace ? race.nextGate() : (jobs && jobs.goal ? jobs.goal() : null);
          return g && isFinite(g.x) && isFinite(g.z) ? { x: Math.round(g.x * 10) / 10, z: Math.round(g.z * 10) / 10 } : null;
        } catch (err) { return null; } })(),
        pos: (() => { try {
          const p2 = (taxi && taxi.root && taxi.root.position) ? taxi.root.position : null;
          /* b668: y كمان — بيبان منه طلوع الرصيف (الطريق 0.79، الرصيف ~1.2) */
          let py = p2 ? p2.y : null;
          try { const bt = taxi && taxi.body && taxi.body.translation ? taxi.body.translation() : null; if (bt && isFinite(bt.y)) py = bt.y; } catch (e) {}
          return p2 && isFinite(p2.x) ? { x: Math.round(p2.x * 10) / 10, z: Math.round(p2.z * 10) / 10, y: py == null ? null : Math.round(py * 100) / 100 } : null;
        } catch (err) { return null; } })(),
        heading: (() => { try {
          let r2 = taxi && taxi.root ? taxi.root.rotation.y : null;
          try { const q = taxi && taxi.body && taxi.body.rotation ? taxi.body.rotation() : null;
            if (q) r2 = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z)); } catch (e) {}
          if (!isFinite(r2)) return null;
          const h = ((r2 % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          return { rad: Math.round(h * 1000) / 1000, deg: Math.round(h * 180 / Math.PI * 10) / 10,
                   dir: { dx: Math.round(Math.sin(h) * 1000) / 1000, dz: Math.round(Math.cos(h) * 1000) / 1000 },
                   zero: '+z', positive: 'toward +x' };
        } catch (err) { return null; } })(),
        bearingGoal: (() => { try {
          const g = (race && race.state && race.state() !== 'idle' && race.nextGate) ? race.nextGate() : (jobs && jobs.goal ? jobs.goal() : null);
          const p3 = taxi && taxi.root ? taxi.root.position : null;
          if (!g || !p3) return null;
          const dx = g.x - p3.x, dz = g.z - p3.z;
          const b = ((Math.atan2(dx, dz) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          return { rad: Math.round(b * 1000) / 1000, deg: Math.round(b * 180 / Math.PI * 10) / 10, dist: Math.round(Math.hypot(dx, dz) * 10) / 10 };
        } catch (err) { return null; } })(),
        speed: (() => { try { const v = taxi && typeof taxi.speed === 'number' ? taxi.speed : null; return v == null ? null : { mps: Math.round(v * 100) / 100, kmh: Math.round(v * 3.6) }; } catch (err) { return null; } })(),
        vel: (() => { try {
          const lv = taxi && taxi.body && taxi.body.linvel ? taxi.body.linvel() : null;
          if (!lv) return null;
          const m = Math.hypot(lv.x, lv.z);
          return m < 0.2 ? { dx: 0, dz: 0, mps: 0 } : { dx: Math.round(lv.x / m * 1000) / 1000, dz: Math.round(lv.z / m * 1000) / 1000, mps: Math.round(m * 100) / 100 };
        } catch (err) { return null; } })() };
    } catch (err) { return { error: String(err && err.message) }; }
  };
  window.__ct4Peek = peekFn;
  /* b884: قراءة الإدخال للقياس بس (QA) — عشان نعرف السحب بيدّي كام توجيه فعلًا،
     بدل ما نخمّن من دوران العربية (اللي بيتلخبط مع الخبطات). */
  window.__ct4=Object.freeze({build:BUILD, peek:peekFn, qaInput: () => {
    try { if (!/qa=1/.test(location.search)) return null; } catch (e) { return null; }
    return { drag:+(input.drag||0).toFixed(3), gas:+(input.gas||0).toFixed(2), gbrake:+(input.gbrake||0).toFixed(2), steer:+(input.steer||0).toFixed(3), throttle:+(input.throttle||0).toFixed(2), brake:+(input.brake||0).toFixed(2), pinGas:!!input.pinGas, kmh:+autoGasState.kmh.toFixed(1) };
  }});
  if (__CT4_QA_BUILD__ && QA_REQUESTED) {
  try { if (new URLSearchParams(location.search).get('thumbs') === '1') startThumbs(scene, cam, engine); } catch (e) {}
  window.__ct4 = {
    build: BUILD,
    /* b1121 (الإدارة): **باب قياس** — من غيره أى تحقيق بصرى بيقف على «شفته حوالين الشارع».
       كلها مقفولة ورا ?qa=1 وبتفضل فى الكود (مش هتتشال). */
    mats: () => { try {
      if (!qaActive()) return null;
      return scene.materials.map((m) => { const t = (m && (m.albedoTexture || m.diffuseTexture)) || null; return { name: m.name, cls: m.getClassName ? m.getClassName() : '', tex: t ? t.name : null, url: t && t.url ? t.url : null, ready: t ? !!t.isReady() : null, u: t ? t.uScale : null, v: t ? t.vScale : null }; });
    } catch (e) { return []; } },
    meshes: () => { try {
      if (!qaActive()) return null;
      return scene.meshes.map((m) => ({ n: m.name, mat: m.material ? m.material.name : null, on: m.isEnabled ? m.isEnabled() : null, v: m.getTotalVertices ? m.getTotalVertices() : 0 }));
    } catch (e) { return []; } },
    hide: (name) => { try { if (!qaActive()) return null; const m = scene.getMeshByName(name); if (!m) return false; m.setEnabled(false); return true; } catch (e) { return false; } },
    /* b1127 (الإدارة): قيم المواد الأرضية **من الجافاسكريبت**، مش من بكسل الشاشة —
       البكسل = لون المادة × الإضاءة، فمقارنته بلون المادة غلط فى الأساس. */
    ground: () => { try {
      if (!qaActive()) return null;
      const g = (n) => { const m = scene.getMaterialByName(n); if (!m) return null; const c = m.albedoColor || m.diffuseColor; return { name: n, tex: !!(m.albedoTexture || m.diffuseTexture), color: c ? '#' + [c.r, c.g, c.b].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('') : null }; };
      return { road: g('roadMat'), sidewalk: g('sidewalkTiles'), plaza: g('paveMat') };
    } catch (e) { return null; } },
    show: (name) => { try { if (!qaActive()) return null; const m = scene.getMeshByName(name); if (!m) return false; m.setEnabled(true); return true; } catch (e) { return false; } },
    peek: () => (window.__ct4Peek ? window.__ct4Peek() : null),
    impact: (h) => (qaActive() ? eco.impact(h) : null),
    raceApi: () => (qaActive() ? race : null),
    pad: (on) => {
      if (!qaActive()) return null;
      padOn = on !== false;
      for (const c of boundaryWalls) c.setEnabled(!padOn);
      if (padOn && !padMesh) {
        padMesh = MeshBuilder.CreateGround('qaPad', { width: 260, height: 260 }, scene);
        const pm = new StandardMaterial('qaPadMat', scene);
        pm.diffuseColor = new Color3(0.24, 0.26, 0.28);
        pm.specularColor = new Color3(0, 0, 0);
        padMesh.material = pm; padMesh.isPickable = false;
        padMesh.position.set(500, 0.012, 0);
      }
      if (padMesh) padMesh.setEnabled(padOn);
      return { on: padOn, x: 500, z: 0, size: 260 };
    },
    engine, scene, streets: STREETS,
    /* b412 (المرحلة ١): بروب الحلبة على شوارع اللعبة الحقيقية — للفحص بس. */
    trackProbe: (seed) => (qaActive() ? buildTrackFromStreets(STREETS, seed || 1) : null),
    /* b420: تجهيز سواقة آلية على الحلبة الجديدة (بدون تيلي بورت) — للفحص بس. */
    trackDrive: (seed, on) => {
      if (!qaActive()) return null;
      if (on === false) { window.__trackDrive = null; return null; }
      /* b669: من غير seed بنستخدم بذرة الحلبة النشطة — قبل كده كان 1 فالمسار مختلف
         عن حلبة السباق والبوابات مش متطابقة والعدّاد مايتقدّمش. */
      const useSeed = (typeof seed === 'number' && seed > 0) ? seed : ((race && race.seed) ? race.seed() : 1);
      const tr = buildTrackFromStreets(STREETS, useSeed);
      if (!tr.ok) return tr;
      const pts = tr.pts;
      const start = pts[0];
      const yaw = Math.atan2(pts[1].x - start.x, pts[1].z - start.z) * 180 / Math.PI;
      window.__ct4.launchAt(start.x, start.z, yaw, 18);   // b423: سرعة ابتدائية ١٨ م/ث — اللفة تخلص جوه نافذة الاختبار
      window.__trackDrive = { pts, best: 0, offTrack: 0, samples: 0, len: tr.length };
      return { ok: true, length: tr.length, gates: tr.gates.length, start: { x: start.x, z: start.z } };
    },
    /* b423 (طلب مينا/المالك): قياس اللفة بخطوة ثابتة ١/٦٠ من غير رندر — اللفة الواحدة
       بتاخد ثواني بدل دقيقتين، فالستة سيدات يتقاسوا في أمر واحد. الفيزياء نفسها،
       نفس taxi.update/world.step/postStep اللي في اللوب، بس من غير رسم. */
    simLap: (seed, seconds) => {
      if (!qaActive()) return null;
      const tr = buildTrackFromStreets(STREETS, seed || 1);
      if (!tr.ok) return tr;
      const pts = tr.pts;
      const start = pts[0];
      const yaw = Math.atan2(pts[1].x - start.x, pts[1].z - start.z) * 180 / Math.PI;
      window.__ct4.launchAt(start.x, start.z, yaw, 18);
      const T = { pts, dist: 0, laps: 0, offTrack: 0, samples: 0, len: tr.length, lateral: 0, exitAt: null, wp: 0 };
      window.__trackDrive = T;
      const total = Math.round((seconds || 150) / FIXED);
      let maxLat = 0, lastX = null, lastZ = null;
      const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      for (let i = 0; i < total; i++) {
        const inp = readInput();
        trackFollow(inp, FIXED);
        taxi.update(FIXED, inp);
        const v0 = taxi.body.linvel();
        world.step();
        taxi.postStep(FIXED, inp, v0);
        taxi.syncVisual();
        const p = taxi.root.position;
        const spdNow = Math.abs(taxi.speed || 0);
        if (lastX !== null) T.dist += Math.hypot(p.x - lastX, p.z - lastZ);
        lastX = p.x; lastZ = p.z;
        if (i % 6 === 0) {
          const pr = projectOnTrack(pts, p);
          T.samples++;
          T.lateral = +Math.abs(pr.lateral).toFixed(2);
          if (T.lateral > maxLat) maxLat = T.lateral;
          if (T.lateral > 9) { T.offTrack++; if (!T.exitAt && T.dist > 30) T.exitAt = { wp: T.wp, x: Math.round(p.x), z: Math.round(p.z), lat: T.lateral, dist: Math.round(T.dist) }; }
        }
        T.laps = Math.floor(T.dist / T.len);
        /* b425: رن طويل (٥ دقايق) مش بيقف عند أول لفة — بيقيس التباطؤ والتعليق. */
        const stopLaps = seconds >= 250 ? 99 : 1;
        if (spdNow < 1 && T.dist > 30) { T.slowSecs = (T.slowSecs || 0) + FIXED; if (T.slowSecs > 6 && !T.stuckAt) T.stuckAt = { x: Math.round(p.x), z: Math.round(p.z), dist: Math.round(T.dist), at: +(i * FIXED).toFixed(0) }; } else { T.slowSecs = 0; }
        if (T.laps >= stopLaps) break;
        if (T.exitAt) break;
      }
      window.__trackDrive = null;
      const ms = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0);
      return { ok: true, seed: seed || 1, length: tr.length, dist: Math.round(T.dist), laps: T.laps, simSecs: +(total * FIXED).toFixed(0), offFrac: +(T.offTrack / Math.max(1, T.samples)).toFixed(3), maxLat, exitAt: T.exitAt, stuckAt: T.stuckAt || null, ms };
    },
    trackPreview: (seed) => {
      if (!qaActive()) return null;
      const tr = buildTrackFromStreets(STREETS, seed || 1);
      if (!tr.ok) return tr;
      if (window.__ct4Track) { try { window.__ct4Track.dispose(); } catch (e) {} }
      window.__ct4Track = buildTrackMeshes(scene, tr);
      const c = tr.pts.reduce((a, p) => ({ x: a.x + p.x / tr.pts.length, z: a.z + p.z / tr.pts.length }), { x: 0, z: 0 });
      camMode = 6;
      dbgLook = [c.x, 70, c.z - 45, c.x, 0, c.z];
      return { ok: true, length: tr.length, gates: tr.gates.length, meshes: window.__ct4Track.meshes.length, center: c };
    },
    // للفحص (?qa=1 بس): مشوار بطول m من مكان العربية. auto (الافتراضي true) بيشغّل سواقة أوتوماتيك
    // ناحية الهدف — بنفس الفيزيا، فالمتر اللي بيتحسب في العداد متر حقيقي مش تحريك.
    setTrip: (m, auto) => {
      if (!qaActive() || !jobs || !jobs.setTrip) return null;
      const t = jobs.setTrip(m);
      autoOn = auto !== false;
      return t ? Object.assign({}, t, { auto: autoOn }) : null;
    },
    autoDrive: (on) => { if (!qaActive()) return null; autoOn = on !== false; return autoOn; },
    sampleSpots: (n) => ((qaActive() && jobs && jobs.sampleSpots) ? jobs.sampleSpots(n) : null),
    trafficLights: () => qaActive() ? traffic.lightState() : null,
    waiting: () => qaActive() ? jobs.waiting() : null,
    qaLaunch: (kmh) => {
      if (!qaActive()) return null;
      const h=window.__ct4.vehicle.heading(),v=kmh/3.6;
      taxi.body.setLinvel({x:Math.sin(h)*v,y:0,z:Math.cos(h)*v},true);
      return kmh;
    },
    hitLog: () => qaActive() ? eco.hitLog() : null,
    impactLog: () => qaActive() ? eco.impactLog() : null,
    deadStops: () => deadStops.slice(),
    launchAt: (x, z, headingDeg, kmh) => {
      if (!qaActive()) return null;
      const h = Number(headingDeg) * Math.PI / 180, v = Number(kmh) / 3.6;
      taxi.body.setTranslation({ x: Number(x), y: 0.9, z: Number(z) }, true);
      taxi.body.setRotation({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, true);
      taxi.body.setLinvel({ x: Math.sin(h) * v, y: 0, z: Math.cos(h) * v }, true);
      taxi.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      return { x: Number(x), z: Number(z), headingDeg: Number(headingDeg), kmh: Number(kmh) };
    },
    setDamage: (n) => { if (!qaActive() || !eco || !eco.qaSet) return null; eco.qaSet({ dmg: Number(n) }); return eco.state().dmg; },
    clearHits: () => { if (qaActive() && eco && eco.clearHits) eco.clearHits(); return true; },
    palms: (x,z,r=35) => qaActive() ? city.palms.filter(p=>Math.hypot(p.x-x,p.z-z)<=r) : null,
    cameraState: () => qaActive() ? ({mode:camMode,pos:cam.position.asArray(),speed:taxi.speed,insidePalms:palmCamera.at(cam.position).map(o=>({id:o.id,part:o.part})),constrained:cameraPalmId}) : null,
    /* b959 (الإدارة/مينا): كاميرا من فوق (top-down) للجرد — __ct4.topDown(80) و__ct4.topDownOff() */
    topDown: (h) => {
      if (!qaActive()) return null;
      try {
        const H = Math.max(20, Math.min(400, +h || 80));
        const px = taxi && taxi.root ? taxi.root.position.x : 0;
        const pz = taxi && taxi.root ? taxi.root.position.z : 62;
        if (!topCam) topCam = new FreeCamera('topQA', new Vector3(px, H, pz), scene);
        topCam.position.set(px, H, pz);
        topCam.setTarget(new Vector3(px, 0, pz));
        topCam.mode = Camera.ORTHOGRAPHIC_CAMERA;
        const half = H * 0.55, asp = (engine.getRenderHeight() || 844) / (engine.getRenderWidth() || 390);
        topCam.orthoLeft = -half; topCam.orthoRight = half;
        topCam.orthoTop = half * asp; topCam.orthoBottom = -half * asp;
        topCam.minZ = 1; topCam.maxZ = H * 3;
        scene.activeCamera = topCam;
        return { x: +px.toFixed(1), z: +pz.toFixed(1), h: H };
      } catch (e) { return null; }
    },
    topDownOff: () => { try { scene.activeCamera = cam; return true; } catch (e) { return false; } },
    collidersNear: (x, z, r) => window.__ct4.physNear(x, z, r),
    physNear: (x, z, r) => {
      const out = [];
      r = r || 8;
      world.forEachCollider ? world.forEachCollider((c) => {
        const t = c.translation();
        const h = c.halfExtents();
        if (Math.abs(t.x - x) <= r + (h ? h.x : 0) && Math.abs(t.z - z) <= r + (h ? h.z : 0)) out.push({ name: colliderNames.get(c.handle) || 'taxi', handle: c.handle, x: Math.round(t.x * 10) / 10, y: Math.round(t.y * 100) / 100, z: Math.round(t.z * 10) / 10, shape: c.shape && c.shape.type, half: c.shape && c.shape.halfExtents ? [c.shape.halfExtents.x, c.shape.halfExtents.y, c.shape.halfExtents.z] : null });
      }) : null;
      return out.slice(0, 40);
    },
    onPad: () => padOn,
    /* b339: عرض سطر المشوار على المستوى الأعلى — اختبار مؤقت السطر من غير سواقة */
    setJob: (t, ms) => { if (!qaActive()) return null; if (hud && hud.setJob) hud.setJob(t, ms); const e = document.querySelector('#job .ar'); return e ? e.textContent : null; },
    /* b341: أدوات قياس الكاب — بتثبت إن الكتابة على `maxFPS` بتغيّر معدل الرندر فعلاً،
       وإن `undefined` بيرجّعه من غير كاب (مش بيوقّف الرندر زي 0). */
    cap: (n) => { if (!qaActive()) return null; setFpsCap(n); return { maxFPS: engine && engine.maxFPS === undefined ? null : (engine ? engine.maxFPS : null), capFps: PERF.capFps || 0, renderScale: renderScale, tuneDone: TUNE.done, floorHit: TUNE.floorHit }; },
    /* b342: راديو الملفات — قراءة الحالة وتشغيل تراك بالرقم (مفيش ملفات في الـbuild لحد دلوقتي) */
    raceObj: () => race,   // b347 QA: قراءة الترتيب وتحريك خصم على المسار
    race: () => (race && race.infoForQA ? race.infoForQA() : null),
    pedsActors: (n) => (peds && peds.setActorCount ? peds.setActorCount(n) : null),
    tier: (n) => (n === undefined ? { tier: qTier, scale: renderScale, fps: +fpsLast.toFixed(1) } : setTier(n)),   // b439
    /* b439: تدقيق التسريب العربي في الوضع الإنجليزي — بيمشي على كل نص ظاهر على الشاشة
       ويرجّع اللي فيه حروف عربية. ده بيحوّل «فيه حاجة ناقصة؟» لرقم. */
    arabicLeaks: () => {
      const out = [];
      try {
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = w.nextNode())) {
          const t = (n.nodeValue || '').trim();
          if (!t || !/[\u0600-\u06FF]/.test(t)) continue;
          const el = n.parentElement;
          if (!el) continue;
          const st = getComputedStyle(el);
          if (st.display === 'none' || st.visibility === 'hidden' || +st.opacity < 0.05) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 2 || r.height < 2) continue;
          if (!out.includes(t)) out.push(t.slice(0, 48));
          if (out.length >= 40) break;
        }
      } catch (e) {}
      return out;
    },   // b353 A/B للمشاة الواقعيين
    pedsInfo: () => (peds ? Object.assign({ count: peds.count, actors: 0, active: peds.active || 0, avoiding: peds.avoiding || 0, costMs: peds.costMs ? peds.costMs() : null }, (peds.avoidStats ? peds.avoidStats() : {}), { inCar: peds.carHit ? !!peds.carHit() : false }) : null),   // b352: race/lap/gate/countdown/elapsed/arrow
    radio: () => (radio ? radio.state() : null),
    radioLoad: () => (radio ? radio.load().then((c) => ({ count: c.tracks.length, ms: radio.state().loadMs, error: radio.state().error })) : null),
    radioPlay: (i) => { const t = radio ? radio.play(i) : null; return t ? (t.title || '') : null; },
    radioMute: (b) => (radio ? radio.setMuted(b) : null),
    radioSeek: (s) => (radio ? radio.seek(s) : null),
    /* b342 QA: عزل الراديو الإجرائي والمحرك عشان أي peak مقاس يبقى منسوب لملف التراك بس */
    audioOff: () => { if (!audio) return null; audio.setRadioOn(false); audio.setVolume('engine', 0); audio.setVolume('wind', 0); return audio.probe(); },
    radioOn: (b) => (radio ? radio.setEnabled(!!b) : null),
    refresh: (hz) => { if (!qaActive()) return null; PERF.refresh = Math.round(hz) || 0; applyFpsCap(); return { refresh: PERF.refresh, maxFPS: engine && engine.maxFPS === undefined ? null : (engine ? engine.maxFPS : null), renderScale: renderScale, tuneDone: TUNE.done, floorHit: TUNE.floorHit }; },
    // الجراج القديم اتشال (b228): العنصر اللي فاضل مخفي ومفيهوش محتوى،
    // فأي حد بينادي عليه بيشوف صفحة بيضا. بنوجّه للمعرض الجديد.
    // b321: الجراج بيفتح على الورشة لو العربية متضررة (مكان زرار التصليح)
    garageOpen: () => (meta ? meta.open((eco && eco.state().dmg > 0) ? 'workshop' : 'showroom') : (garage ? garage.open() : null)),
    vehicle: {
      pos: () => { const p = taxi.body.translation(); return [p.x, p.y, p.z]; },
      speed: () => {
        const v = taxi.body.linvel();
        const r = taxi.body.rotation();
        const yaw = Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.z * r.z));
        return (v.x * Math.sin(yaw) + v.z * Math.cos(yaw)) * 3.6; // forward = positive (+Z في محور العربية)
      },
      maxKmh: () => +(taxi.maxSpeed * 3.6).toFixed(1),
      // ?qa=1 بس: ضبط التعديلات مباشرة عشان قياس السرعة القصوى والفرملة على أي سقف
      setTuning: (t) => { if (!qaActive()) return null; taxi.setTuning(t || {}); return { maxKmh: +(taxi.maxSpeed * 3.6).toFixed(1), tuning: taxi.tuning }; },
      heading: () => { const r = taxi.body.rotation(); const yaw = Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.z * r.z)); return yaw; },
      velRaw: () => { const v = taxi.body.linvel(); return { x: v.x, z: v.z }; },
      wheelContact: () => [0, 1, 2, 3].map((i) => !!taxi.vc.wheelIsInContact(i)),
      /* b1223: مدة كل مستوى — ٣ دقايق لكل واحد. */
      levels: () => (qaActive() && chals && chals.levels ? chals.levels() : null),
      /* b1220 (الإدارة): أزواج التلامس الفعلية — أى كوليدر لامس العربية دلوقتى وبأى
         عمق، مع اسمه. ده اللى بيقول مين ماسك العربية لما تبقى واقفة على أرض مستوية
         والعجل شايل والغاز مفتوح. */
      contacts: () => { try {
        if (!qaActive() || !taxi || !taxi.collider || !world) return null;
        const rows = [];
        world.contactPairsWith(taxi.collider, (other) => {
          try {
            if (!other || other.handle === taxi.collider.handle) return;
            const nm = colliderNames.get(other.handle) || ('?' + (other.shape ? other.shape.type : ''));
            let depth = 0, nrm = null, cnt = 0;
            world.contactPair(taxi.collider, other, (m) => {
              try {
                const nn = m.normal(); nrm = [+(+nn.x).toFixed(2), +(+nn.y).toFixed(2), +(+nn.z).toFixed(2)];
                cnt = m.numContacts();
                for (let i = 0; i < cnt; i++) { let d = 0; try { d = m.contactDist(i); } catch (e) {} if (d < depth) depth = d; }
              } catch (e) {}
            });
            rows.push({ name: nm, depth: +depth.toFixed(3), n: nrm, contacts: cnt });
          } catch (e) {}
        });
        return { engine: Math.round(taxi.lastEngine || 0), speed: +(taxi.speed || 0).toFixed(2), rows };
      } catch (e) { return null; } },
      /* b1197 (تشخيص): انزلاق العجل — سرعة سطح العجل مقابل سرعة الجسم. */
      slip: () => {
        const r = [0,1,2,3].map((i) => { try { return taxi.vc.wheelRotation(i) || 0; } catch (e) { return 0; } });
        const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
        const dt = Math.max(1e-3, (now - (taxi._slipAt || now - 16)) / 1000);
        const prev = taxi._slipPrev || r.slice();
        taxi._slipAt = now; taxi._slipPrev = r.slice();
        const R = taxi.wheelR || 0.34;
        const wheels = r.map((v, i) => { const w = (v - prev[i]) / dt; return { rads: +w.toFixed(1), surf: +(Math.abs(w) * R).toFixed(2) }; });
        let vcInfo = null; try { vcInfo = { ticks: taxi.vcTicks || 0, dt: +(taxi.vcLastDt || 0).toFixed(4), num: taxi.vc.numWheels ? taxi.vc.numWheels() : null, sus: [0,1,2,3].map((i) => { try { return +(+taxi.vc.wheelSuspensionForce(i)).toFixed(0); } catch (e) { return null; } }), cont: [0,1,2,3].map((i) => { try { return !!taxi.vc.wheelIsInContact(i); } catch (e) { return null; } }), fimp: [0,1,2,3].map((i) => { try { return +(+taxi.vc.wheelForwardImpulse(i)).toFixed(0); } catch (e) { return null; } }),
          nrm: [0,1,2,3].map((i) => { try { const n = taxi.vc.wheelContactNormal(i); return n ? [+n.x.toFixed(3), +n.y.toFixed(3), +n.z.toFixed(3)] : null; } catch (e) { return null; } }),
          rot2: [0,1,2,3].map((i) => { try { return +(+taxi.vc.wheelRotation(i)).toFixed(3); } catch (e) { return null; } }),
          steerW: [0,1,2,3].map((i) => { try { return +(+taxi.vc.wheelSteering(i)).toFixed(4); } catch (e) { return null; } }),
          angvel: (() => { try { const a = taxi.body.angvel(); return [+a.x.toFixed(3), +a.y.toFixed(4), +a.z.toFixed(3)]; } catch (e) { return null; } })(), simp: [0,1,2,3].map((i) => { try { return +(+taxi.vc.wheelSideImpulse(i)).toFixed(0); } catch (e) { return null; } }), len: [0,1,2,3].map((i) => { try { return +(+taxi.vc.wheelSuspensionLength(i)).toFixed(3); } catch (e) { return null; } }) }; } catch (e) {}
        let api = null;
        try { api = Object.getOwnPropertyNames(Object.getPrototypeOf(taxi.vc)).filter((n) => /wheel|force|speed|rotation|slip/i.test(n)); } catch (e) {}
        const extra = {};
        try { extra.eng2 = taxi.vc.wheelEngineForce ? [0,1,2,3].map((i) => +(+taxi.vc.wheelEngineForce(i)).toFixed(0)) : null; } catch (e) {}
        try { extra.cvs = taxi.vc.currentVehicleSpeed ? +(+taxi.vc.currentVehicleSpeed()).toFixed(2) : null; } catch (e) {}
        try { extra.rot = taxi.vc.wheelRotation ? [0,1,2,3].map((i) => +(+taxi.vc.wheelRotation(i)).toFixed(3)) : null; } catch (e) {}
        return { body: +(Math.abs(taxi.speed || 0)).toFixed(2), engine: Math.round(taxi.lastEngine || 0), wheels, vcInfo, extra, snap: taxi.vcSnap || null };
      },
      reset: () => taxi.reset(),
      resetToStart: () => {
        // «رجوع للبداية» = نقطة الانطلاق فعلًا + مشوار جديد.
        // lastValid بتاعة الـrescue بس (العربية علقت جوه بلوك).
        taxi.reset();
        snapCamera();
        if (jobs) jobs.start();
      },
    camMode: () => camMode,
    // b314: تحكم كامل في كاميرا المراجعة + تحطيط العربية في إحداثي (QA بس)
    cam: (az = 35, dist = 7, h = 2.2) => {
      if (!qaActive()) return null;
      camOverride = { az: Number(az) || 0, dist: Math.max(2, Number(dist) || 7), h: Number(h) || 2.2 };
      camMode = 7;
      return camOverride;
    },
    camReset: () => { if (!qaActive()) return null; camOverride = null; camMode = 0; return true; },
    /* b752: اللي كان هنا (camMode/cam/camReset/place/toast) كانوا نسخ مكرّرة جوّه vehicle
       — والنسخ دي كانت بتفوّض على __ct4.vehicle.* يعني على نفسها، فكانت بتلف على الفاضي.
       النسخ الحقيقية فوق هي اللي شغالة، وtoast اتنقل بره vehicle (كان مدفون جوّاه). */
    place: (x, z) => {
      if (!qaActive()) return null;
      const px2 = Number(x), pz2 = Number(z);
      if (!isFinite(px2) || !isFinite(pz2)) return null;
      taxi.body.setTranslation({ x: px2, y: 0.85, z: pz2 }, true);
      taxi.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      taxi.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      try { taxi.root.position.set(px2, taxi.root.position.y, pz2); } catch (e) {}
      try { camPos.set(px2, camPos.y, pz2); } catch (e) {}
      return { x: px2, z: pz2 };
    },
    },
    /* b1241: اختبار مسار الرجوع — بيفرض الإرجاع فورًا بدل ما نستنى ١٨٠ فريم. */
    pbrGuardTest: () => { try { pbrGuardOff = true; const n = simplifyMaterials(); const left = scene.materials.filter((m) => m && m.getClassName && m.getClassName() === 'PBRMaterial' && /^(taxi[-_]|trGLB_taxi)/i.test(m.name || '')).length; return { converted: n, taxiStillPBR: left }; } catch (e) { return { err: String(e && e.message) }; } },
    stats: () => ({ cars: (traffic && typeof traffic.count === 'number') ? traffic.count : vehicles.length, parked: (traffic && typeof traffic.parkedCount === 'number') ? traffic.parkedCount : 0, peds: peds.count, phys_bodies: world.bodies.len(), meshes: scene.meshes.length, active: scene.getActiveMeshes().length }),
    quality: () => qualityKey, setQuality: (k) => setQuality(k), setTime: (k) => applyTime(k), screens: () => screens,
    perf: () => ({
      fps: +fpsRingAvg().toFixed(1), fpsFrames: fpsRingN, fpsWindow: FPS_RING.length,
      /* b993: الاسم المعروض بقى مستوى الـtier الفعلي مش qTier — كان ?tier=high بيطلع
         «متوسط» في التقرير لأن سلّم الدقة ٣ درجات وسلّم المشاة ٤. */
      tier: qTier, tierLabel: autoTierLabel(AUTOT.picked === null ? qTier : AUTOT.picked), autoLevel: AUTOT.picked, scale: renderScale, preset: q ? q.key : null,
      autoTier: { done: AUTOT.done, picked: AUTOT.picked, level: AUTOT.level, fps: +AUTOT.fps.toFixed(1), saved: AUTOT.saved, measured: AUTOT.frames, tMs: Math.round(AUTOT.t || 0), warm: AUTOT.warm },
      dc: perf.draws, triangles: Math.round(perf.triangles),
      dcShadow: perf.sdraws, trianglesShadow: Math.round(perf.striangles),
      dcTotal: perf.draws + perf.sdraws, trianglesTotal: Math.round(perf.triangles + perf.striangles),
      max: perf.max, active: scene.getActiveMeshes().length
    }),
    pedsForceTier: (n) => (peds && peds.forceTier ? peds.forceTier(n === undefined ? null : n) : null),
    pedsParts: () => (peds && peds.partCost ? peds.partCost() : null),
    /* b808 QA: كام مشّاي شغال عليه الموديل الحقيقي دلوقتي */
    pedsHero: () => (peds && peds.heroOn) || 0,
    /* b810 QA: مسافة تفعيل الموديل الحقيقي — 0 يعني كل المشاة مجسمات (للمقارنة البصرية) */
    pedsHeroDist: (m) => { try { peds.heroDist = +m; return peds.heroDist; } catch (e) { return -1; } },
    offRoadway: (x, z) => offRoadway(x, z),
    /* b824 (الإدارة): لوج كل تحريك مباشر للعربية — عشان «التنقّل ١٧ م» يتقال سببه
       بالكود مش بالتخمين. بيرجّع آخر ٢٠ حركة مع اسم الدالة اللي نادت. */
    tpLog: () => tpLog.slice(-20),
    velLog: () => velLog.slice(-20),
    stallLog: () => stallLog.slice(-20),
    stallLogClear: () => { stallLog.length = 0; return true; },
    stallFast: () => stallFast.slice(-20),
    velLogClear: () => { velLog.length = 0; return true; },
    tpLogClear: () => { tpLog.length = 0; return true; },
    kerbState: () => ({ t: +kerbOffT.toFixed(2) }),
    /* b844 (المالك/مينا): فحص مسار السباق — يمشي على خط الحلبة ويرجّع كل مصادم أقرب من tol
       متر، بالاسم والإحداثيات. أي مصادم اسمه '?' (unlabelled) أو 'city block' على الخط
       = المسار مش جاهز. شغّله قبل أي «تم». */
    pathAudit: (tol) => {
      const T = tol || 6;
      let pts = [];
      try { const c = race && race.circuitForMap ? race.circuitForMap() : null; pts = (c && c.pts) || []; } catch (e) {}
      if (!pts.length) return { err: 'no-circuit' };
      const seen = new Map();
      let samples = 0;
      const step = 3;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const n = Math.max(1, Math.round(len / step));
        for (let k = 0; k < n; k++) {
          const x = a.x + (b.x - a.x) * (k / n), z = a.z + (b.z - a.z) * (k / n);
          samples++;
          try {
            world.forEachCollider((c) => {
              try {
                const t = c.translation();
                const d = Math.hypot(t.x - x, t.z - z);
                if (d > T) return;
                const nm = colliderNames.get(c.handle) || '?';
                if (/^(ground|road|sidewalk|kerb)$/i.test(nm)) return;
                if (/^trafficCar/i.test(nm)) return;
                if (/^parkedBus$/i.test(nm)) return;
                if (/^race rival/i.test(nm)) return;   // b846 (المالك): الخصوم على الحلبة بالمفروض — مش عيب
                /* b845: المهم مش المسافة للمركز — المهم **الخلوص**: أقرب وش للمصادم للخط.
                   عربية بعرض ١٫٩م (نص ٠٫٩٥) + هامش ٠٫٥ = أي خلوص أقل من ١٫٥م يعتبر على الخط. */
                let he = 0;
                try { const s2 = c.shape; if (s2 && s2.halfExtents) he = Math.max(s2.halfExtents.x, s2.halfExtents.z); } catch (e) {}
                const clear = Math.max(0, d - he);
                const key = nm + '|' + Math.round(t.x) + '|' + Math.round(t.z);
                if (!seen.has(key)) seen.set(key, { name: nm, x: +t.x.toFixed(1), y: +t.y.toFixed(1), z: +t.z.toFixed(1), d: +d.toFixed(1), he: +he.toFixed(1), clear: +clear.toFixed(1) });
              } catch (e) {}
            });
          } catch (e) {}
        }
      }
      const list = Array.from(seen.values()).sort((a, b) => a.clear - b.clear);
      /* b845: «جاهز» = مفيش حاجة واقفة على الخط فعليًا (خلوص < ١٫٥م). المصادم اللي بعيد
         بخلوص كافي مش مشكلة، حتى لو اسمه '?'. */
      const bad = list.filter((o) => o.clear < 1.5);
      const unlabelled = list.filter((o) => o.name === '?');
      return { samples, total: list.length, bad: bad.length, unlabelled: unlabelled.length, ready: bad.length === 0, list: list.slice(0, 40) };
    },
    /* b814 QA: كوليدرات ثابتة حوالين نقطة — للتحقيق في «حاجز مش مرئي» */
    /* b866 (مينا): كانت فيه نسخة تانية من collidersNear بتفلتر بالمسافة للمركز بس،
       فكانت عمياء عن الأجسام الطويلة (حواجز ٢٤ متر). بقت نفس physNear بالظبط. */
    collidersNear: (x, z, r) => window.__ct4.physNear(x, z, r),
    pedsHeroInfo: () => {
      if (!peds || !peds.heroes) return [];
      let cp = null, hd = 0;
      try { cp = taxi.root.position; const r = taxi.body.rotation(); hd = Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.z * r.z)); } catch (err) {}
      return peds.heroes.map((h, i) => ({
        i, ready: h.ready(), en: h.root.isEnabled(), y: +h.root.position.y.toFixed(2),
        x: +h.root.position.x.toFixed(1), z: +h.root.position.z.toFixed(1),
        loop: h._ped && h._ped.loop ? [+h._ped.loop.w.toFixed(1), +h._ped.loop.d.toFixed(1)] : null,
        carLat: (cp && h._ped && typeof h._ped._x === 'number') ? +((-(h._ped._x - cp.x) * Math.cos(hd)) + ((h._ped._z - cp.z) * Math.sin(hd))).toFixed(2) : null,
        carFwd: (cp && h._ped && typeof h._ped._x === 'number') ? +(((h._ped._x - cp.x) * Math.sin(hd)) + ((h._ped._z - cp.z) * Math.cos(hd))).toFixed(2) : null,
        kids: h.root.getChildMeshes().map(m => {
          let bb = null;
          try { const e = m.getBoundingInfo().boundingBox.extendSize; bb = [+e.x.toFixed(2), +e.y.toFixed(2), +e.z.toFixed(2)]; } catch (err) {}
          let ap = null;
          try { const a = m.getAbsolutePosition(); ap = [+a.x.toFixed(1), +a.y.toFixed(1), +a.z.toFixed(1)]; } catch (err) {}
          return m.name + ':' + (m.isEnabled() ? 'on' : 'off') + ':' + (m.isVisible ? 'v' : 'h') + ':bb' + JSON.stringify(bb) + ':at' + JSON.stringify(ap);
        }).slice(0, 3)
      }));
    },
    pedsTiers: () => {
      const t = [0, 0, 0, 0]; let vis = 0;
      try { for (const p of peds.peds) { if (p.visible) { t[p.lod || 0]++; vis++; } } } catch (e) {}
      return { count: peds.count, visible: vis, tiers: t };
    },
    eco: () => eco.state(),
    /* b451 (مينا): احداثيات محطات البنزين + كائنات الاقتصاد والمشاوير للفحص.
       المحطة ميش واحد مدمج (اسمه مش station) — عشان كده مالقتهاش بالاسم. */
    stationsPos: () => (eco && eco.stations ? eco.stations.map((s) => ({ x: Math.round(s.x * 10) / 10, z: Math.round(s.z * 10) / 10, yaw: s.yaw })) : null),
    stationMeshes: () => {
      const out = [];
      for (const m of scene.meshes) {
        const nm = (m.name || '').toLowerCase();
        if (/^st|station|pump|fuel|pomp/.test(nm)) out.push({ name: m.name, tri: Math.round(m.getTotalIndices ? m.getTotalIndices() / 3 : 0) });
      }
      return out;
    },
    ecoObj: () => (qaActive() ? eco : null),
    jobsObj: () => (qaActive() ? jobs : null),
    // ?qa=1 بس: نفس مسار زرار التفويلة/الإصلاح في المحطة بالحرف — لاختبار الدخان من الكونسول
    ecoRefuel: () => (qaActive() && eco && eco.refuel ? eco.refuel() : null),
    ecoRepair: () => (qaActive() && eco && eco.repair ? eco.repair() : null),
    rescue: () => (rescue ? rescue.rescue('manual') : null),
    rescueInfo: () => (rescue ? { count: rescue.count(), last: rescue.last(), stuck: rescue.stuckFor() } : null),
    turbo: () => (turbo ? turbo.state() : null),
    map: () => (map ? { big: map.isBig(), guide: map.guidance(), view: map.view ? map.view() : null } : null),
    toggleMap: (v) => (map ? map.toggle(v) : null),
    audio: () => (audio ? audio.state() : null),
    audioProbe: () => (audio ? audio.probe() : null),
    drift: () => qaActive() ? ({ active: taxi.driftActive, angle: taxi.driftAngle, speed: taxi.driftSpeed }) : null,
    input: () => ({ throttle: input.throttle, brake: input.brake, steer: input.steer, handbrake: input.handbrake, turbo: input.turbo, keys: Object.keys(input.keys).filter((k) => input.keys[k]), g: { gas: input.gas || 0, brake: input.gbrake || 0, hand: input.ghand || 0, turbo: input.gturbo || 0, drag: input.drag || 0 }, ctl: getControlsScheme() }),
    goal: () => (jobs && jobs.goal ? jobs.goal() : null),
    impacts: () => (eco && eco.impactLog ? eco.impactLog() : null),
    dmgLog: () => (eco && eco.dmgLog ? eco.dmgLog() : null),
    stallLog: () => stallLog.slice(),
    /* b610: كل كوليدر جوّه ٣ م من نقطة، بأي شكل (مش مستطيلات بس) — عشان الوقفات
       اللي بتسجل c: [] نعرف سببها. */
    near3: (qx, qz, r) => {
      const out = []; const R = r || 3;
      try {
        world.forEachCollider((c) => {
          try {
            const t = c.translation();
            if (Math.abs(t.y) > 4) return;
            const d = Math.hypot(t.x - qx, t.z - qz);
            if (d > R) return;
            let he = null; try { const sh = c.shape; if (sh && sh.halfExtents) he = { x: +sh.halfExtents.x.toFixed(2), y: +sh.halfExtents.y.toFixed(2), z: +sh.halfExtents.z.toFixed(2) }; } catch (e) {}
            out.push({ name: colliderNames.get(c.handle) || 'unlabelled', d: +d.toFixed(2), x: +t.x.toFixed(2), z: +t.z.toFixed(2), type: (c.shape && c.shape.type) || '?', he, sensor: !!(c.isSensor && c.isSensor()) });
          } catch (e) {}
        });
      } catch (e) {}
      out.sort((a, b) => a.d - b.d);
      return out.slice(0, 8);
    },
    /* b605: إيه اللي واخد مكان معيّن — كل كوليدر الـAABB بتاعه فيه، بالاسم والحجم */
    blockers: (qx, qz, pad) => {
      const out = [];
      const P = pad || 0;
      try {
        world.forEachCollider((c) => {
          try {
            const t = c.translation();
            let hx = null, hz = null;
            try { const he = c.halfExtents ? c.halfExtents() : null; if (he) { hx = he.x; hz = he.z; } } catch (e) {}
            if (hx == null) { const sh = c.shape; if (sh && sh.halfExtents) { hx = sh.halfExtents.x; hz = sh.halfExtents.z; } }
            if (hx == null) return;
            if (Math.abs(t.x - qx) <= hx + P && Math.abs(t.z - qz) <= hz + P) {
              out.push({ name: colliderNames.get(c.handle) || 'unlabelled', x: +t.x.toFixed(2), z: +t.z.toFixed(2), hx: +hx.toFixed(2), hz: +hz.toFixed(2), sensor: !!c.isSensor() });
            }
          } catch (e) {}
        });
      } catch (e) {}
      return out;
    },
    stallPeak: () => +stallPeak.toFixed(2),
    /* كل اللي لامس العربية دلوقتي، بالاسم — عشان نعرف الحشر سببه إيه بالظبط */
    contacts: () => { const out = []; try { world.contactPairsWith(taxi.collider, (other) => { if (other.handle === groundColliderHandle) { out.push({ name: 'ground', impulse: 0, ny: 1 }); return; } let imp = 0, ny = 0; try { world.contactPair(taxi.collider, other, (mm) => { const n = mm.normal(); for (let i = 0; i < mm.numContacts(); i++) imp += Math.abs(mm.contactImpulse(i)) * Math.hypot(n.x, n.z); ny = n.y; }); } catch (err) {} out.push({ name: colliderNames.get(other.handle) || 'unlabelled', impulse: Math.round(imp), ny: +ny.toFixed(2) }); }); } catch (e) {} return out; },
    /* b592 (مينا): قياس ارتفاع جسم العربية — 0.79 على الأسفلت، وبيوصل 0.863 في لحظات. */
    taxiY: () => { try { const t = taxi.body.translation(); return { y: +t.y.toFixed(3), x: +t.x.toFixed(1), z: +t.z.toFixed(1), speed: +(taxi.speed || 0).toFixed(1) }; } catch (e) { return null; } },
    /* b586 (مينا): هوك فحص يزوّد العربية لنقطة الهدف الحالية (استلام أو تسليم) — عشان
       نقدر نتأكد إن الأجرة والبقشيش والمحفظة بيتحدّثوا قدام اللاعب. ?qa=1 بس. */
    qaTeleportToGoal: () => {
      if (!qaActive()) return null;
      const g = jobs && jobs.goal ? jobs.goal() : null;
      if (!g) return null;
      try { taxi.body.setTranslation({ x: g.x, y: 1.2, z: g.z }, true); taxi.body.setLinvel({ x: 0, y: 0, z: 0 }, true); taxi.syncVisual(); } catch (e) { return null; }
      return { x: g.x, z: g.z, kind: g.kind };
    },
    stalls: () => (jobs && jobs.stalls ? jobs.stalls() : null),
    choosePax: (id) => qaActive() && jobs && jobs.choose ? jobs.choose(id) : false,
    pax: () => ({ list: (jobs && jobs.candidates) ? jobs.candidates() : [], choose: (id) => (jobs && jobs.choose) ? jobs.choose(id) : false }),
    jobState: () => (jobs && jobs.debug ? jobs.debug().state : null),
    tripState: () => (jobs && jobs.state ? jobs.state() : null),
    rivals: () => (qaActive() && race && race.rivals ? race.rivals() : null),
    raceFinish: (secs, place, reward) => (qaActive() && race && race.finishForQA ? race.finishForQA(secs, place, (typeof reward === 'number' ? { reward } : undefined)) : null),
    forceDrop: () => (qaActive() && jobs && jobs.forceDrop ? jobs.forceDrop() : null),
    finishTrip: () => (qaActive() && jobs && jobs.qaDeliver ? jobs.qaDeliver() : null),
    // ?qa=1 بس: تغيير المحفظة الحقيقية (مش شاشة الكاش) عشان يتجرّب الشراء فعليًا
    // ?qa=1 بس: قطع الغيار (العملة التانية) عشان اختبار التطويرات يبقى ممكن
    setGems: (n) => {
      if (!qaActive()) return null;
      try { const g = Math.max(0, Math.round(Number(n) || 0)); localStorage.setItem('ct4.gems.v1', JSON.stringify(g)); if (meta && meta.open) meta.open('workshop'); return g; } catch (e) { return null; }
    },
    setMoney: (n) => {
      if (!qaActive() || !jobs || !jobs.addMoney || !jobs.money) return null;
      const want = Math.max(0, Math.round(Number(n) || 0));
      jobs.addMoney(want - jobs.money());
      return jobs.money();
    },
    // تشخيص QA بس: حالة المشوار + عدّاد الحلقة + عدّاد الانتظار (مش موجود في نسخة اللعب)
    jobInfo: () => (__CT4_QA_BUILD__ && jobs && jobs.state ? { state: jobs.state().state, wait: jobs.wait(), upd: jobs.upd() } : null),
    // للفحص: تجربة إنقاذ فورية — بترجّع هل لقى مكان يرجّع العربية له
    // قاعدة: كل عنصر تفاعلي لازم نداء يثبت إن الضغط عليه بيغيّر حالة مقروءة.
    // وchanged:false لوحدها مش دليل — لازم disabled + why، وإلا "زرار مكسور" و"زرار معطل صح" بيبقوا نفس المخرج.
    tapProbe: () => {
      const out = [];
      const chk = (name, sel, state, reason) => {
        const el = document.querySelector(sel);
        if (!el) { out.push({ name, found: false, verdict: 'missing' }); return; }
        const disabled = !!el.disabled || el.getAttribute('aria-disabled') === 'true';
        const before = state(); el.click(); const after = state();
        const changed = JSON.stringify(before) !== JSON.stringify(after);
        const why = reason ? reason(disabled, changed) : (changed ? 'state_changed' : (disabled ? 'disabled_by_design' : 'no_change'));
        out.push({ name, found: true, disabled, before, after, changed, why, verdict: (!changed && !disabled) ? 'suspect' : 'ok' });
      };
      // اللي جوه شاشة (الورشة) بيتقاس الأول — لأن اللي براها بينقلك لشاشة تانية
      chk('repair', '[data-workshop-repair]',
        () => { const b = document.querySelector('[data-workshop-repair]'); return b ? (b.disabled + ':' + b.textContent.trim().slice(0, 12)) : null; },
        (dis, ch) => dis ? 'insufficient_funds' : (ch ? 'repaired' : 'enabled_but_no_change'));
      // حالة partbuy الحقيقية = القطع + نص التوست، مش نص الزرار (الزرار مش بيتغير، الرسالة هي اللي بتظهر)
      chk('partbuy', '[data-buy-part]',
        () => { let g = 0; try { g = (meta && meta.state ? (meta.state().gems || 0) : 0); } catch (e) {} const t = document.querySelector('body > .m-toast'); return g + ':' + (t ? t.textContent.trim().slice(0, 24) : ''); },
        (dis, ch) => dis ? 'price_above_balance' : (ch ? 'toast_or_gems_changed' : 'enabled_but_nothing_happened'));
      chk('paxToggle', '#paxToggle',
        () => !!(hud && hud.paxOpen && hud.paxOpen()),
        (dis, ch) => ch ? 'toggled' : 'no_candidates_or_locked');
      chk('job', '#job',
        () => !!(document.getElementById('job') && document.getElementById('job').classList.contains('open')),
        (dis, ch) => ch ? 'expanded' : 'no_job_text');
      chk('dailyChip', '#dailyChip',
        () => (meta && meta.name ? meta.name() : null),
        (dis, ch) => ch ? 'opened_screen' : 'screen_did_not_open');
      // missing مش عيب: العنصر ببساطة مش على الشاشة الحالية. العيب هو changed:false مع disabled:false.
      const suspects = out.filter((x) => x.verdict === 'suspect');
      return { all: out, suspects: suspects.map((x) => x.name), ok: suspects.length === 0 };
    },
    // للفحص: اقفل الإنقاذ التلقائي عشان المطلق يتقاس لوحده
    rescueAuto: (on) => { if (!rescue || !rescue.setNoAuto) return null; rescue.setNoAuto(on === false); return true; },
    rescueDebug: () => (rescue && rescue.debug ? rescue.debug() : null),
    rescueTry: () => { if (!rescue || !rescue.tryNow) return null; const before = rescue.info ? rescue.info().count : null; const r = rescue.tryNow(); return { fired: r !== null, last: r, countBefore: before, countAfter: rescue.info ? rescue.info().count : null }; },
    kerb: () => (rescue && rescue.kerbFor ? { secs: rescue.kerbFor(), shake: Math.round(rescue.kerbShake() * 1000) / 1000, toasts: rescue.kerbToasts ? rescue.kerbToasts() : 0 } : null),
    // الاسم الصح: ده مش حساس رصيف — ده «بنزين مضغوط والعربية مش بتتحرك» (wheelspin).
    wheelspin: () => (rescue && rescue.kerbFor ? { secs: rescue.kerbFor(), shake: Math.round(rescue.kerbShake() * 1000) / 1000, toasts: rescue.kerbToasts ? rescue.kerbToasts() : 0 } : null),
    assistOn: (on) => { assistOff = (on === false); return !assistOff; },
    stallReset: () => (jobs && jobs.stallReset ? jobs.stallReset() : null),
    hud: () => hud,
    meta: () => meta,
    /* b395: توزيع أفضل نتايج التحديات — للكونسول والفحص، عشان العتبات تتراجع على بيانات حقيقية. */
    chalStart: (id) => { try { chals.start(id); return true; } catch (e) { return false; } },
    chalFinish: (id, vals) => { try { return chals.finishForQA(id, vals); } catch (e) { return { error: String(e && e.message) }; } },
    chalDiag: () => { try { return chals.diag(); } catch (e) { return null; } },
    chalStats: () => { try { const s = chals && chals.stats ? chals.stats() : []; try { console.log('[ct4chal] ' + JSON.stringify(s)); } catch (e) {} return s; } catch (e) { return []; } },
    setLang: (v) => setLang(v),
    daily: () => daily,
    chalsObj: () => (qaActive() ? chals : null),
    /* b448 QA: مواقع المشاة النشطين — عشان نقدر نوقف الكاميرا جنب واحد ونقارن الراس قبل/بعد */
    pedsPos: (i) => (qaActive() && peds && peds.positionsForQA ? peds.positionsForQA(typeof i === 'number' ? i : undefined) : null),
    /* b678 (مينا): مشّاي واحد بمعرّفه الثابت + وقوف العربية ورا مشّاي **على الطريق** */
    pedById: (i) => (qaActive() && peds && peds.pedById ? peds.pedById(i) : null),
    pedRoad: (back, kmh) => {
      /* b679 (مينا): الأداة ممنوع ترجع null — بترجع دايمًا كائن، وبتدوّر على أقرب مشّاي على
         الأسفلت في أي حتة في المدينة لو مفيش واحد قريب. */
      if (!peds || !peds.roadPeds || !taxi) return { error: 'no peds/taxi', hint: 'the game must be running' };
      if (!qaActive()) return { error: 'qa inactive', hint: 'add ?qa=1 to the URL' };
      const list = peds.roadPeds();
      if (!list.length) return { error: 'no road peds', roadPeds: 0, count: peds.count || 0 };
      const c = taxi.root.position;
      list.sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z));
      const t0 = list[0];
      const back2 = Number(back) || 10, v = (Number(kmh) || 0) / 3.6;
      const h = Math.atan2(t0.nx, t0.nz);
      const px = t0.x - t0.nx * back2, pz = t0.z - t0.nz * back2;
      taxi.body.setTranslation({ x: px, y: 0.9, z: pz }, true);
      taxi.body.setRotation({ x: 0, y: Math.sin(h / 2), z: 0, w: Math.cos(h / 2) }, true);
      taxi.body.setLinvel({ x: Math.sin(h) * v, y: 0, z: Math.cos(h) * v }, true);
      taxi.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      return { id: t0.id, ped: { x: +t0.x.toFixed(1), z: +t0.z.toFixed(1) }, car: { x: +px.toFixed(1), z: +pz.toFixed(1) }, dir: { x: t0.nx, z: t0.nz }, roadPeds: list.length, kmh: Number(kmh) || 0 };
    },
    /* b682 (المالك): أداة حشر حقيقية — تلزق العربية ٠٫٤م من وش مبنى وتدوس وتلف العجلة،
       وترجع الأرقام بدل التخمين. لازم تتحل بـawait. */
    stuckTest: (maxSec) => new Promise((resolve) => {
      try {
        if (!qaActive()) return resolve({ error: 'qa inactive', hint: 'add ?qa=1' });
        const c = taxi.root.position;
        const list = (window.__ct4 && window.__ct4.collidersNear ? window.__ct4.collidersNear(c.x, c.z, 40) : [])
          .filter((o) => o.name !== 'ground' && o.half && o.half[1] < 8 && o.half[0] > 1.2 && o.half[2] > 1.2);
        if (!list.length) return resolve({ error: 'no building nearby', hint: 'drive into the city first' });
        const w = list[0];
        const half = w.half;
        /* المكان: على محيط المبنى من ناحية العربية نفسها + ٠٫٤م، والوشّ ناحيته.
           (الصناديق في المدينة ملفوفة بزاوية، فمحور x مش مضمون — بنستخدم الاتجاه من المركز.) */
        let dx = c.x - w.x, dz = c.z - w.z;
        let L = Math.hypot(dx, dz);
        if (L < 0.5) { dx = 1; dz = 0; L = 1; }
        dx /= L; dz /= L;
        const rad = Math.max(half[0], half[2]) + 0.4;
        const px = w.x + dx * rad, pz = w.z + dz * rad;
        const yaw = Math.atan2(-dx, -dz);   // ناحية المبنى
        taxi.body.setTranslation({ x: px, y: 0.9, z: pz }, true);
        taxi.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
        taxi.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        taxi.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        const g0 = jobs && jobs.goal ? jobs.goal() : null;
        const dGoal = g0 ? Math.round(Math.hypot(g0.x - px, g0.z - pz)) : null;
        let t0 = 0;
        let creepMax = 0, rescuedAt = null, messageShown = '';
        let before = { x: px, z: pz };
        const prevDrive = window.__qa ? window.__qa.__drive : null;
        if (window.__qa) window.__qa.__drive = (inp) => { inp.throttle = 1; inp.brake = 0; inp.steer = 1; };
        let started = false;
        const iv = setInterval(() => {
          const p = taxi.root.position;
          /* b682: الأساس بياخد من الموضع الفعلي بعد ما الفيزيا تستقر، مش من الإحداثي المطلوب */
          if (!started) { started = true; before = { x: p.x, z: p.z }; t0 = performance.now(); return; }
          const dbg2 = (rescue && rescue.debug) ? rescue.debug() : {};
          if (dbg2 && typeof dbg2.creep === 'number' && dbg2.creep > creepMax) creepMax = dbg2.creep;
          let ts = [];
          try { ts = window.__qa && window.__qa.toasts ? window.__qa.toasts() : []; } catch (e) {}
          const msg = ts.length ? String(ts[ts.length - 1].txt || ts[ts.length - 1].text || '') : '';
          if (!rescuedAt && msg && /رجّعتك|وقفت مكانك|طريق|stuck|back on/i.test(msg)) { rescuedAt = +((performance.now() - t0) / 1000).toFixed(1); messageShown = msg; }
          const moved = Math.hypot(p.x - before.x, p.z - before.z);
          const secs = (performance.now() - t0) / 1000;
          if (rescuedAt || secs > (Number(maxSec) || 16) || moved > 12) {
            clearInterval(iv);
            if (window.__qa) window.__qa.__drive = prevDrive;
            const p2 = taxi.root.position;
            resolve({ creepSeconds: +creepMax.toFixed(1), rescuedAt, messageShown,
              carMovedAfter: +Math.hypot(p2.x - px, p2.z - pz).toFixed(2),
              distanceToGoalAtStart: dGoal, nearGoal: !!(dbg2 && dbg2.nearGoal),
              wall: { x: w.x, z: w.z, name: w.name }, start: { x: +px.toFixed(1), z: +pz.toFixed(1) }, waitedSecs: +secs.toFixed(1) });
          }
        }, 150);
      } catch (e) { resolve({ error: String(e && e.message) }); }
    }),
    /* b684: قراءة حياة المشوار الحقيقية + إجبار انتهاء الصبر (من jobs) */
    tripLife: () => (qaActive() && jobs && jobs.qaTripLife ? jobs.qaTripLife() : null),
    rescueState: () => (rescue && rescue.state ? rescue.state() : null),
    expirePatience: () => (qaActive() && jobs && jobs.qaExpirePatience ? jobs.qaExpirePatience() : null),
    setFuel: (n) => { try { if (eco && eco.qaSet) { eco.qaSet({ fuel: Number(n) }); return true; } } catch (e) {} return false; },
    /* b445: أبطأ الأنظمة بالمللي ثانية + سجل النطّات + تكسير المثلثات */
    /* b618: عدّادات الفيزيك + عدد خطوات الفريم — عشان نعرف لو السبب عدد أجسام */
    freezeNow: () => { try { return freezeStaticMeshes(); } catch (e) { return -1; } },
    ttStart: (n) => (race && race.startTT ? race.startTT(n) : null),
    ttInfo: () => (race ? { tt: race.ttMode ? race.ttMode() : null, ghostTime: race.ghostTime ? race.ghostTime() : null, recLen: race.recLen ? race.recLen() : 0, state: race.state ? race.state() : null } : null),
    trackCheck: () => (race && race.seedCheck ? race.seedCheck() : null),
    raceInfo: () => (race ? { id: (race.trackId ? race.trackId() : null), len: (race.trackLen ? race.trackLen() : 0), tracks: (race.tracks ? race.tracks() : null), state: (race.state ? race.state() : null) } : null),
    kerbHaptic: (surf) => (qaActive() ? kerbHaptic(surf || 'curb', 10) : null),
    raceFx: () => ({ slip: (() => { try { return !!(race && race.slipstream && race.slipstream()); } catch (e) { return null; } })(), slipCeil: taxi ? taxi.slipCeil : null, vibCount, engineGain: (() => { try { const a = audio && audio.state ? audio.state() : null; return a && a.categories ? a.categories.engine : null; } catch (e) { return null; } })(), fovPulse: +fovPulseT.toFixed(2), surface: camFxState.surface, fov: cam ? +cam.fov.toFixed(3) : null, base: cam ? +fovForViewport(engine).toFixed(3) : null, vib: +lastKerbVibAt.toFixed(0) }),
    lastImpact: () => (taxi ? taxi.lastImpact : null),   // b749: كان اسمه impact وبيغطي على اللي بينفّذ خبطة
    adaptInfo: () => ({ level: +ADAPT.level.toFixed(2), scaling: +(engine ? engine.getHardwareScalingLevel() : 0).toFixed(2), fps: +(engine ? engine.getFps() : 0).toFixed(1), max: ADAPT_MAX, minRes: ADAPT_MIN_RES, floorHit: ADAPT.floorHit, render: engine ? [engine.getRenderWidth(), engine.getRenderHeight()] : null }),
    physInfo: () => {
      let bodies = null, colliders = null;
      try { bodies = world.bodies ? world.bodies.len() : null; } catch (e) {}
      try { colliders = world.colliders ? world.colliders.len() : null; } catch (e) {}
      return { bodies, colliders, steps: physStepsLast, fps: +(fpsEma || 0).toFixed(1) };
    },
    perfSystems: () => {
      const out = [];
      for (const k in SYS) out.push({ name: k, ema: +SYS[k].ema.toFixed(2), last: +SYS[k].last.toFixed(2), max: +SYS[k].max.toFixed(1) });
      out.sort((a, b) => b.ema - a.ema);
      return out;
    },
    hitches: () => HITCHES.slice(-12),
    heapMb: () => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null),
    triBreakdown: () => {
      const g = Object.create(null);
      for (const m of scene.meshes) {
        if (!m.isEnabled || !m.isEnabled() || !m.getTotalIndices) continue;
        const inst = (m.instances && m.instances.length) || (m.thinInstanceCount || 0) || 1;
        const tri = (m.getTotalIndices() / 3) * inst;
        if (!(tri >= 1)) continue;
        const key = (m.name || 'mesh').split(/[_\-.]/)[0].slice(0, 14);
        const r = g[key] || (g[key] = { group: key, tri: 0, meshes: 0, base: 0, inst: 0 });
        r.tri += tri; r.meshes++;
        r.base += m.getTotalIndices() / 3;                 // مثلثات الشكل الواحد
        r.inst += inst > 1 ? inst : 1;                     // عدد النسخ
      }
      const arr = Object.keys(g).map((k) => g[k]).sort((a, b) => b.tri - a.tri);
      let total = 0; for (const r of arr) total += r.tri;
      return { total: Math.round(total), groups: arr.slice(0, 14).map((r) => ({ group: r.group, tri: Math.round(r.tri), meshes: r.meshes, base: Math.round(r.base), inst: r.inst })) };
    },   // b444 QA: لإنهاء تحدي زمني/دريفت وفحص كارت النتيجة (مقفول برّه ?qa=1)
    paint: () => (taxi && taxi.paintMat ? taxi.paintMat.albedoColor.toHexString() : null),
    lobby: () => ({ open: !!(lobby && lobby.isOpen()), panel: !!(hud && hud.panelOpen && hud.panelOpen()) }),
    hudPanelOpen: () => !!(hud && hud.panelOpen && hud.panelOpen()),
    openModals: () => modalList().filter((l) => l.on()).map((l) => l.n),
    // للفحص فقط: وقفة من غير أي قايمة (زي حالة الجهاز اللي بيسيب اللعبة paused)
    setPaused: (v) => { if (qaActive()) qaPaused = !!v; },
    lobbyOpen: () => { if (lobby) lobby.open(); },
    lobbyClose: () => { if (lobby) lobby.close(); },
    nav: () => { const el = document.getElementById('ct4arrow'); return el ? { on: el.classList.contains('on'), deg: (el.querySelector('svg') || {}).style ? el.querySelector('svg').style.transform : '' } : null; },
    horn: () => doHorn(),
    /* b358/b752: توست حقيقي من نفس مسار showToast — للقياس بس (?qa=1) */
    toast: (t, ms, type) => { if (!qaActive()) return null; try { hud.toast(String(t || 'قيس'), ms || 4000, type || 'warn'); return true; } catch (e) { return null; } },
    /* b753: فحص الميش/الترانسفورم في المشهد — لازم لتشخيص «شخصية ملزوقة في العربية»
       وللتأكد إن موديل معيّن اتحمّل بتكستشرته. QA بس. */
    sceneProbe: (re) => {
      if (!qaActive()) return null;
      try {
        const rx = new RegExp(re || 'humanActor|pax|officer|walkAway', 'i');
        const t = taxi && taxi.root ? taxi.root.position : { x: 0, z: 0 };
        const out = [];
        const push = (n, kind) => {
          if (!rx.test(n.name)) return;
          const p2 = n.getAbsolutePosition ? n.getAbsolutePosition() : null;
          if (!p2) return;
          let mat = null, tex = false, verts = null;
          try { if (n.material) { mat = n.material.name; tex = !!(n.material.albedoTexture || n.material.diffuseTexture); } } catch (e) {}
          try { verts = n.getTotalVertices ? n.getTotalVertices() : null; } catch (e) {}
          out.push({ kind, name: n.name.slice(0, 34), parent: n.parent ? n.parent.name.slice(0, 24) : null, en: n.isEnabled ? n.isEnabled() : null, vis: n.isVisible === undefined ? null : n.isVisible, x: +p2.x.toFixed(1), y: +p2.y.toFixed(1), z: +p2.z.toFixed(1), d: +Math.hypot(p2.x - t.x, p2.z - t.z).toFixed(1), mat, tex, verts });
        };
        scene.transformNodes.forEach((n) => push(n, 'tn'));
        scene.meshes.forEach((n) => push(n, 'mesh'));
        out.sort((a, b) => a.d - b.d);
        return { n: out.length, near: out.slice(0, 18) };
      } catch (e) { return { error: String(e && e.message).slice(0, 120) }; }
    },
    /* b754: تشخيص «بخبط في الهواء» — كوليدر قريب من التاكسي + هل فيه ميش ظاهر في نفس المكان */
    ghostProbe: (r) => {
      if (!qaActive()) return null;
      const R = Number(r) || 8;
      const t = taxi && taxi.root ? taxi.root.position : { x: 0, z: 0 };
      const out = [];
      try {
        world.forEachCollider((c) => {
          try {
            const p3 = c.translation();
            const d = Math.hypot(p3.x - t.x, p3.z - t.z);
            if (d > R) return;
            if (taxi && taxi.collider && c.handle === taxi.collider.handle) return;
            const body = c.parent ? c.parent() : null;
            const he = c.shape && c.shape.halfExtents ? [ +c.shape.halfExtents.x.toFixed(2), +c.shape.halfExtents.y.toFixed(2), +c.shape.halfExtents.z.toFixed(2) ] : null;
            let meshAt = null;
            for (const m of scene.meshes) {
              if (!m.isEnabled() || m.isVisible === false) continue;
              if (!m.getTotalVertices || !m.getTotalVertices()) continue;
              const mp = m.getAbsolutePosition();
              if (Math.hypot(mp.x - p3.x, mp.z - p3.z) < 2.2 && Math.abs(mp.y - p3.y) < 2.5) { meshAt = m.name.slice(0, 30); break; }
            }
            out.push({ name: colliderNames.get(c.handle) || 'unlabelled', d: +d.toFixed(2), x: +p3.x.toFixed(1), z: +p3.z.toFixed(1), he, dyn: !!(body && body.isDynamic && body.isDynamic()), fixed: !!(body && body.isFixed && body.isFixed()), sensor: !!(c.isSensor && c.isSensor()), meshAt });
          } catch (e) {}
        });
      } catch (e) { return { error: String(e && e.message).slice(0, 120) }; }
      out.sort((a, b) => a.d - b.d);
      return out.slice(0, 14);
    },
    /* b894 (الإدارة): كولايدرات **الـAABB بتاعها بيتقاطع** مع مستطيل حوالين نقطة —
       مش اللي مركزها قريب. البلوكات الكبيرة كانت بتفلت من `near3`. */
    aabbNear: (qx, qz, r) => {
      const out = []; const R = r || 6;
      try {
        world.forEachCollider((c) => {
          try {
            const sh = c.shape; if (!sh || !sh.halfExtents) return;
            const he = sh.halfExtents; if (!(he.x > 0)) return;
            const t = c.translation();
            if (Math.abs(t.y) > 6) return;
            const ox = Math.min(t.x + he.x, qx + R) - Math.max(t.x - he.x, qx - R);
            const oz = Math.min(t.z + he.z, qz + R) - Math.max(t.z - he.z, qz - R);
            if (ox <= 0 || oz <= 0) return;
            out.push({ name: colliderNames.get(c.handle) || 'unlabelled', x: +t.x.toFixed(2), z: +t.z.toFixed(2), he: { x: +he.x.toFixed(2), y: +he.y.toFixed(2), z: +he.z.toFixed(2) }, sensor: !!(c.isSensor && c.isSensor()), faceW: +(t.x - he.x).toFixed(2), faceE: +(t.x + he.x).toFixed(2), faceS: +(t.z - he.z).toFixed(2), faceN: +(t.z + he.z).toFixed(2) });
          } catch (e) {}
        });
      } catch (e) {}
      return out.slice(0, 12);
    },
    /* b888 (الإدارة/مينا): الأداة كانت بترجّع عربيات المرور بس — المتسابقين (kinematic)
       مش ظاهرين، فمفيش طريقة تقيس خبطة متسابق واحدة. بقوا جزء من نفس القراءة بـ
       model:'race rival' عشان يتفلتروا لوحدهم. */
    /* b933: عدّاد حقيقي للـdraw calls والمثلثات في الفريم — الحكم على الأداء من الشاشة
       مش من الشجرة (glDraw/glTri بيتقاسوا من نداءات WebGL نفسها). */
    /* b1017 (مينا): `stats()` كان بيرجّع draw/tri/frames = صفر لأن عدّاد الـGL
       (glFrames) مش شغال على المسار العادي. بقى بيرجع لعدّاد `perf` اللي بيقيس
       من `scene.getEngine()._drawCalls` — نفس الرقم اللي الـHUD بيطبعه. */
    stats: () => ({
      draw: glFrames ? Math.round(glDraw / glFrames) : Math.round(perf.draws),
      tri: glFrames ? Math.round(glTri / glFrames) : Math.round(perf.triangles),
      frames: glFrames || fpsRingN, fps: Math.round(fpsLast || 0),
      meshes: scene.meshes.length, active: scene.getActiveMeshes().length,
      cars: (traffic && typeof traffic.count === 'number') ? traffic.count : null,
      peds: peds ? peds.count : null,
      perfLevel, tier: qTier, shadows: !!(scene && scene.shadowsEnabled),
      bootMs: (window.__ct4Boot && window.__ct4Boot.bootMs) || null, modelSwapAt: window.__ct4ModelSwapAt || null,
      trafficHalf: !!window.__ct4TrafficHalf, detailK: (window.__ct4DetailK === undefined ? 2 : window.__ct4DetailK),
    }),
    trafficProbe: () => {
      const out = (traffic && traffic.cars) ? traffic.cars.map((c, i) => ({ i, model: c.model, x: +c.node.position.x.toFixed(1), z: +c.node.position.z.toFixed(1), en: !!(c.node.isEnabled && c.node.isEnabled()), rb: !!(c.rb && c.rb.isEnabled && c.rb.isEnabled()), parked: !!c.parked })) : [];
      try { if (race && race.rivalsForQA) race.rivalsForQA().forEach((a) => out.push({ i: 'rival' + a.i, model: 'race rival', x: a.x, z: a.z, speed: a.speed, total: a.total, out: a.out, finished: a.finished })); } catch (e) {}
      return out;
    },
    /* b755: تدقيق الكوليدرات ضد الميش — كل كوليدر (مش sensor) ليه footprint في
       المستوى ومالوش ميش ظاهر فوقه = «بخبط في الهواء». بيرجّع القائمة بالأسماء. */
    colliderAudit: (lim) => {
      if (!qaActive()) return null;
      const tol = 0.6, out = [], ghostOther = [];
      let other = 0;
      const meshes = [];
      for (const m of scene.meshes) {
        try {
          if (!m.isEnabled() || m.isVisible === false || !m.getTotalVertices || !m.getTotalVertices()) continue;
          const bb = m.getBoundingInfo().boundingBox;
          meshes.push({ name: m.name, minx: bb.minimumWorld.x, maxx: bb.maximumWorld.x, minz: bb.minimumWorld.z, maxz: bb.maximumWorld.z, miny: bb.minimumWorld.y, maxy: bb.maximumWorld.y });
        } catch (e) {}
      }
      let checked = 0;
      try {
        world.forEachCollider((c) => {
          try {
            if (c.isSensor && c.isSensor()) return;
            if (taxi && taxi.collider && c.handle === taxi.collider.handle) return;
            const sh = c.shape;
            if (!sh) return;
            if (!sh.halfExtents) {
              /* b956: أشكال مش صندوقية (أسطوانة/كرة/كبسولة) — كانت بتتخطى في الفحص،
                 فـ«الخبطات غير المرئية» مكانت هتبان فيه. بنفحصها بنقطة + نصف قطر. */
              other++;
              const t2 = c.translation();
              if (t2.y > 3) return;
              const r2 = (sh.radius || 0.5) + tol;
              let near2 = false;
              for (const m of meshes) {
                if (t2.x < m.minx - r2 || t2.x > m.maxx + r2 || t2.z < m.minz - r2 || t2.z > m.maxz + r2) continue;
                near2 = true; break;
              }
              if (!near2) ghostOther.push({ name: colliderNames.get(c.handle) || 'unlabelled', x: +t2.x.toFixed(1), y: +t2.y.toFixed(1), z: +t2.z.toFixed(1), r: +(sh.radius || 0).toFixed(2) });
              return;
            }
            const he = sh.halfExtents;
            if (!(he.x > 0) || he.x > 250 || he.z > 250) return;
            const nm = colliderNames.get(c.handle) || 'unlabelled';
            if (/^(ground|map perimeter)$/i.test(nm)) return;
            const t = c.translation();
            if (t.y - he.y > 2.5) return;
            checked++;
            const x0 = t.x - he.x - tol, x1 = t.x + he.x + tol, z0 = t.z - he.z - tol, z1 = t.z + he.z + tol;
            let hitMesh = null, best = 1e9;
            for (const m of meshes) {
              if (m.minx > x1 || m.maxx < x0 || m.minz > z1 || m.maxz < z0) continue;
              const dx = Math.max(m.minx - t.x, 0, t.x - m.maxx), dz = Math.max(m.minz - t.z, 0, t.z - m.maxz);
              const d = Math.hypot(dx, dz);
              if (d < best) { best = d; hitMesh = m.name; }
            }
            if (hitMesh === null) out.push({ name: nm, x: +t.x.toFixed(1), y: +t.y.toFixed(1), z: +t.z.toFixed(1), he: [ +he.x.toFixed(2), +he.y.toFixed(2), +he.z.toFixed(2) ] });
          } catch (e) {}
        });
      } catch (e) { return { error: String(e && e.message).slice(0, 120) }; }
      return { checked, meshes: meshes.length, ghosts: out.length, list: out.slice(0, Number(lim) || 40), otherShapes: other, ghostOther: ghostOther.length, otherList: ghostOther.slice(0, Number(lim) || 20) };
    },
    say: (t) => (audio ? audio.say(t) : null),
    crash: (p) => (audio ? audio.crash(p) : null),
    weather: () => (weather ? weather.state() : null),
    setWeather: (k) => weather && weather.setWx(k),
    setHour: (h) => weather && weather.setHour(h),
    liveClock: (on) => weather && weather.setLive(on)
  };  window.__ct4traffic = traffic;

  /* b958: ?impactlog=1 يخلي كل خبطة تتطبع على console.log */
  try { window.__ct4ImpactLogToConsole = new URLSearchParams(location.search).has('impactlog'); } catch (e) {}
  if (new URLSearchParams(location.search).has('auto')) input.keys.up = true;
  if (new URLSearchParams(location.search).has('map')) setTimeout(() => openBigMap(), 700);
  if (new URLSearchParams(location.search).has('story')) setTimeout(startStoryMode, 800);
  if (new URLSearchParams(location.search).has('chals')) setTimeout(() => chals && chals.open(), 700);
  if (new URLSearchParams(location.search).has('race')) setTimeout(() => race && race.start(1), 900);   // b701 (المالك): لفّة واحدة — لفّتين كانت ضعف مسافة «٤× المشوار»
  if (new URLSearchParams(location.search).has('garage')) setTimeout(() => garage && garage.open(), 700);
  const tq = new URLSearchParams(location.search).get('time');
  if (tq && TOD[tq]) setTimeout(() => applyTime(tq), 500);
  const pz = new URLSearchParams(location.search).get('pause');
  if (pz !== null) setTimeout(() => screens && screens.open(['settings','controls','about'].includes(pz) ? pz : 'pause'), 700);
  /* b497 (مينا): ?test=pickup — اللاعب يبدأ على ١٠ متر من حلقة أقرب راكب،
     عشان اختبار الركوب والعداد والأجرة يبقى ممكن من غير سواقة طويلة. */
  const testMode = new URLSearchParams(location.search).get('test');
  /* b505 (المالك): ?test=triprun — يبدأ والراكب راكب والمشوار شغال والعداد ماشي،
     من غير أي سواقة، عشان اختبار الإلغاء/العداد/الأجرة يبقى ممكن لأي حد. */
  if (testMode === 'pickup' || testMode === 'triprun') {
    const startOff = testMode === 'triprun' ? 0 : 10;
    /* بيستنى لحد ما اللاعب يدخل المدينة فعلًا (اللوبي بيقفل) وبعدها بيحطّه
       على ١٠ متر من حلقة أقرب راكب. */
    const applyTest = () => {
      try {
        if (jobs && jobs.startMission) jobs.startMission({ kind: 'ride' });
        const g = jobs && jobs.goal ? jobs.goal() : null;
        const dbg = jobs && jobs.debug ? jobs.debug() : null;
        if (!g) return;
        const ax = dbg && dbg.pick ? dbg.pick.axis : 'x';
        const bx = ax === 'x' ? g.x - startOff : g.x;
        const bz = ax === 'x' ? g.z : g.z - startOff;
        const yaw = ax === 'x' ? Math.PI / 2 : 0;
        const b = taxi.body;
        b.setTranslation({ x: bx, y: 1.2, z: bz }, true);
        /* b520: في triprun العربية تبدأ مواجهة الوجهة عشان اختبار التسليم يبقى ممكن من غير لف. */
        if (testMode === 'triprun') {
          /* b520: الدوران لازم يتظبط بعد ما اللعبة تثبّت العربية في مكانها (كان بيتمسح في نفس الفريم). */
          /* b521: الراكب راكب والعربية بتتحط على ٣٥ متر من حلقة النزول ومواجهة لها،
             عشان اختبار التسليم والأجرة يخلص في نص دقيقة. */
          const faceGoal = (place) => {
            try {
              const gg = jobs.goal(); if (!gg) return;
              let t2 = taxi.body.translation();
              if (place) {
                const dx = t2.x - gg.x, dz = t2.z - gg.z, L = Math.hypot(dx, dz) || 1;
                const nx = gg.x + (dx / L) * 35, nz = gg.z + (dz / L) * 35;
                taxi.body.setTranslation({ x: nx, y: 1.2, z: nz }, true);
                taxi.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
                t2 = { x: nx, z: nz };
              }
              const gy = Math.atan2(gg.x - t2.x, gg.z - t2.z);
              taxi.body.setRotation({ x: 0, y: Math.sin(gy / 2), z: 0, w: Math.cos(gy / 2) }, true);
              taxi.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
            } catch (e) {}
          };
          setTimeout(() => faceGoal(false), 1200); setTimeout(() => faceGoal(true), 3500); setTimeout(() => faceGoal(true), 6000);
        }
        b.setLinvel({ x: 0, y: 0, z: 0 }, true);
        b.setAngvel({ x: 0, y: 0, z: 0 }, true);
        b.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
        if (hud && hud.toast) hud.toast('وضع الاختبار: أنت على 10 متر من الراكب', 4000, 'info');
      } catch (e) {}
    };
    /* b531 (الإدارة/صوفيا): الفلاج كان بيموت لأن اللوبي بيفضل مفتوح — الشرط كان بيستنى
       اللاعب يدخل المدينة بنفسه. بقى الفلاج بيدخل لوحده: يقفل شاشة أول تشغيل ويضغط
       «ادخل المدينة»، وبعدها يطبّق وضع الاختبار. */
    const enterCity = () => {
      try { const it = document.getElementById('intro'); const b = document.getElementById('istart'); if (it && !it.hidden && b) b.click(); } catch (e) {}
      try {
        const lb = document.getElementById('lobby');
        if (lb && !lb.hidden) { const p = lb.querySelector('button[data-mode="play"]'); if (p) p.click(); }
      } catch (e) {}
    };
    /* b531: كان بيستنى اللوبي يتقفل مرة واحدة، ولو اللوبي لسه مقفول وقت التحميل
       الفلاج بيموت في صمت. بقى: بيدخل المدينة لوحده، وبيكرر المحاولة لحد ما المشوار
       يبدأ فعلًا (state = drop/pickup)، وبعدها بيقف. */
    let tries = 0;
    const iv = setInterval(() => {
      const lb = document.getElementById('lobby');
      const it = document.getElementById('intro');
      if ((lb && !lb.hidden) || (it && !it.hidden)) { enterCity(); if (tries++ > 120) clearInterval(iv); return; }
      let st = null;
      try { st = jobs && jobs.state ? jobs.state().state : null; } catch (e) {}
      if (st === 'drop' || st === 'pickup') { clearInterval(iv); return; }
      if (tries++ > 60) { clearInterval(iv); return; }
      applyTest();
    }, 500);
    setTimeout(() => clearInterval(iv), 120000);
  }
  if (new URLSearchParams(location.search).has('chase')) setTimeout(() => jobs && jobs.startMission({ kind: 'chase', cash: 120 }), 600);
  const dbg = new URLSearchParams(location.search).get('cam');
  if (dbg === 'orbit') camMode = 2;
  if (dbg === 'side') { camMode = 3; }
  if (dbg === 'top') { camMode = 4; }
  if (dbg === 'at') {
    const sp = new URLSearchParams(location.search);
    DBG.x = parseFloat(sp.get('x') || '0'); DBG.y = parseFloat(sp.get('y') || '1.6');
    DBG.z = parseFloat(sp.get('z') || '0'); DBG.yaw = parseFloat(sp.get('yaw') || '0');
    camMode = 5;
  }
  }
}


function applyWeather(p, W) {
  if (p.regenSky && skyDome) {
    const st = skyTex(scene, { ...p.sky, haze: p.skyMidHaze || 0 });
    const mm = skyDome.material;
    if (mm.emissiveTexture) mm.emissiveTexture.dispose();
    mm.emissiveTexture = st;
  }
  if (sun) { sun.direction = new Vector3(p.dir[0], p.dir[1], p.dir[2]); sun.intensity = p.sunI; sun.diffuse = Color3.FromHexString(p.sun); }
  if (scene) { scene.fogColor = Color3.FromHexString(p.fog); scene.fogDensity = p.fogD; }
  if (ambLight) ambLight.intensity = p.amb;
  if (pipeline && pipeline.imageProcessing) pipeline.imageProcessing.exposure = p.exposure;
  if (glowLayer) glowLayer.intensity = p.glow;
  if (envTex) scene.environmentIntensity = p.envI;
  if (city) for (const mm of city.signMats) mm.emissiveColor = new Color3(p.sign, p.sign, p.sign);
  if (taxi) taxi.tuning.grip = W.grip;
}

const TOD_HOURS = { morning: 7.5, noon: 13, sunset: 17.6, dusk: 19.3, night: 22.5 };

// مفاتيح لتحديد سبب بطء الرسم: ?nobloom=1 ?nofxaa=1 ?novignette=1 ?notonemap=1
const FXP = (() => { try { return new URLSearchParams(QA_REQUESTED?location.search:''); } catch (e) { return { has: () => false }; } })();
function setupPipeline() {
  if (pipeline) { pipeline.dispose(); pipeline = null; }
  if(q.key==='mobile'){
    const image=scene.imageProcessingConfiguration;
    image.applyByPostProcess=false;image.toneMappingEnabled=!FXP.has('notonemap');
    image.toneMappingType=1;image.exposure=TOD[timeKey].exposure;image.contrast=1.1;image.vignetteEnabled=false;
    return;
  }
  pipeline = new DefaultRenderingPipeline('pipe', q.fxaa, scene, [scene.activeCamera]);
  pipeline.fxaaEnabled = !!q.fxaa && !FXP.has('nofxaa');
  pipeline.bloomEnabled = !!q.bloom && !FXP.has('nobloom');
  pipeline.bloomThreshold = 0.75;
  pipeline.bloomWeight = 0.32;
  pipeline.bloomKernel = 32;
  pipeline.imageProcessingEnabled = true;
  pipeline.imageProcessing.toneMappingEnabled = !FXP.has('notonemap');
  pipeline.imageProcessing.toneMappingType = 1;
  pipeline.imageProcessing.exposure = TOD[timeKey].exposure;
  pipeline.imageProcessing.contrast = 1.1;
  pipeline.imageProcessing.vignetteEnabled = q.key !== 'mobile' && !FXP.has('novignette');
  pipeline.imageProcessing.vignetteWeight = 2.0;
}

function applyTime(k) {
  timeKey = k;
  const t = TOD[k];
  if (skyDome) {
    const st = skyTex(scene, t.sky);
    const m = skyDome.material;
    if (m.emissiveTexture) m.emissiveTexture.dispose();
    m.emissiveTexture = st;
  }
  if (sun) { sun.direction = t.sunDir.clone(); sun.intensity = t.sunI; sun.diffuse = Color3.FromHexString(t.sun); }
  if (scene) { scene.fogColor = Color3.FromHexString(t.fog); scene.fogDensity = t.fogD; }
  if (ambLight) ambLight.intensity = t.amb;
  /* b1073 (الإدارة): الفلاج ?lighttest=1 كان بيتقرا ويتنفّذ مرة واحدة، وبعدها
     applyTime بيرجّع الشدة الأصلية — فمينا شاف amb 0.71 وsun 3.71. بقى فيه
     override ثابت بيتطبّق فى آخر applyTime، وبيتنادى من الكونسول:
     __ct4ForceLight(0, 2) */
  try {
    if (window.__ct4LightOverride) {
      if (ambLight) ambLight.intensity = window.__ct4LightOverride.amb;
      if (sun) sun.intensity = window.__ct4LightOverride.sunI;
    }
  } catch (e) {}
  if (scene)scene.imageProcessingConfiguration.exposure=t.exposure;
  if (glowLayer) glowLayer.intensity = t.glow;
  if (envTex) scene.environmentIntensity = k === 'night' ? 0.25 : k === 'dusk' ? 0.45 : 0.9;
  if (city) {
    // اللافتات بتضيء نفسها (emissive)، فسطعها بيتظبط من emissiveColor
    const s = k === 'night' ? 1.0 : k === 'dusk' ? 0.95 : k === 'sunset' ? 0.92 : k === 'noon' ? 0.72 : 0.82;
    for (const m of city.signMats) m.emissiveColor = new Color3(s, s, s);
  }
  if (hud) hud.setTime(k);
  if (weather && TOD_HOURS[k] !== undefined) weather.setHour(TOD_HOURS[k]);
}

// طبقة الـglow بتضيف تمريرة رسم كاملة؛ المستويات اللي فيها glow: false مش بتدفعها
function ensureGlow() {
  glowLayer = null;   // b440: الجلو اتشال من الباندل (preset الموبايل كان بيقفله)
}

// نقاط بداية للمراجعة بالعين: ?spot=shops | sign | square | street
const SPOTS = {
  // البداية عند الرصيف مش في نص الحارة: الوقوف في الحارة كان بيعمل طابور ورا التاكسي
  street: { x: -10, z: 62, yaw: Math.PI },
  shops:  { x: -6, z: 30, yaw: 1.5708,         // قدام صف محلات شارع التحرير
            cam: { x: -15, y: 3.4, z: 24, yaw: 0.62 } },
  sign:   { x: -6, z: 30, yaw: 1.5708,         // قدام لافتة محل قريبة
            cam: { x: -17, y: 2.9, z: 30, yaw: 1.5708 } },
  square: { x: 60, z: 90, yaw: -1.5708,        // جوّه ميدان التحرير
            cam: { x: 72, y: 3.2, z: 90, yaw: -1.5708 } }
};
// ?at=x,z — تنقل العربية لنقطة محددة (للمراجعة بالعين والفحص)
function atPoint() {
  if(!QA_REQUESTED)return null;
  try {
    const v = new URLSearchParams(location.search).get('at');
    if (!v) return null;
    const p = v.split(',').map(Number);
    if (p.length < 2 || !isFinite(p[0]) || !isFinite(p[1])) return null;
    return { x: p[0], z: p[1] };
  } catch (e) { return null; }
}

function spotKey() {
  if(!QA_REQUESTED)return '';
  try { return new URLSearchParams(location.search).get('spot') || ''; } catch (e) { return ''; }
}
function spawnPose() {
  const atp = atPoint();
  if (atp) return { x: atp.x, z: atp.z, yaw: Math.PI };
  const k = spotKey();
  return (k && SPOTS[k]) ? SPOTS[k] : SPOTS.street;
}
let dbgLook = null;
function applySpotCam() {
  if(!QA_REQUESTED)return;
  const lk = new URLSearchParams(location.search).get('look');
  if (lk) {
    const n = lk.split(',').map(Number);
    if (n.length === 6 && n.every((v) => isFinite(v))) { dbgLook = n; camMode = 6; return; }
  }
  const atp = atPoint();
  const sp = atp || SPOTS[spotKey()];
  if (!sp || !sp.cam) return;
  DBG.x = sp.cam.x; DBG.y = sp.cam.y; DBG.z = sp.cam.z; DBG.yaw = sp.cam.yaw;
  camMode = 5;
}

function setQuality(k) {
  qualityKey = k; q = PRESETS[k]; saveQuality(k);
  // b304: على الموبايل الدقة بقت محسوبة من قياس (renderScale)، مش رقم ثابت
  if (q.key === 'mobile') applyRenderScale(engine, initialRenderScale()); else engine.setHardwareScalingLevel(q.scaling);
  if (scene.activeCamera) scene.activeCamera.maxZ = q.key === 'mobile' ? 260 : q.drawDist * 3.2;
  if (peds) peds.setCount(q.peds);
  if (QA_REQUESTED && new URLSearchParams(location.search).has('nopeds')) peds.setCount(0);
  /* b440: مفيش ظلال — الملف اتشال من الباندل */
  if (shadowGen) { try { shadowGen.dispose(); } catch (e) {} shadowGen = null; }
  setupPipeline();
  ensureGlow();
  if (hud) hud.setQuality(k);
}

/* b822 (الإدارة): كاشف تعليق — الغاز مفتوح والعربية صفر ٣ ثواني → ترجع ورا نصف متر
   لوحدها بدل ما اللاعب يفضل محبوس في كورنر. */
let stuckT = 0, stuckLastAt = 0, nudgePrevAt = -1e9, wallToastAt = -1e9;
function stuckWatch(dt, inp) {
  try {
    /* b867 (مينا): الشرط كان بيقرا input.gas/input.throttle — والحقول دي مش موجودة في
       input (البنزين في input.touch.gas والقيادة في inp.throttle). عشان كده «ارجع لورا»
       ما ظهرتش ولا مرة. بقى بياخد نفس الـinp اللي العربية بتتحرك بيه. */
    const gas = !!((inp && ((inp.throttle || 0) > 0.1 || (inp.gas || 0) > 0.1))
      || (input && input.touch && (input.touch.gas || 0) > 0.1));
    const sp = taxi && taxi.speed ? Math.abs(taxi.speed) : 0;
    if (!gas || sp > 1 / 3.6) { stuckT = 0; stuckHintShown = false; return; }
    stuckT += dt;
    /* b859 (مينا): نزحة النص متر مش كفاية لما العربية تتحشر فعلًا (رصيف/ركن/كولایدر).
       لو البنزين مضغوط ٦ ثواني كاملة والسرعة صفر — إنقاذ كامل لأقرب أسفلت فاضي. */
    if (stuckT >= 6) {
      stuckT = 0;
      const nowMs6 = Date.now();
      if (nowMs6 - stuckLastAt >= 4000) {
        stuckLastAt = nowMs6;
        /* b867 (مينا): الإنقاذ كان بينزّلها على «أقرب أسفلت» وترجع تتزنق تاني. جوّه السباق
           بنحطها على **أقرب نقطة في خط المسار** وبنتجاه البوابة الجاية. */
        let placed = false;
        try {
          if (race && race.state && race.state() === 'run' && race.guideToGate && taxi && taxi.body) {
            const g = race.guideToGate(taxi.root.position);
            const ng = race.nextGate ? race.nextGate() : null;
            if (g && Number.isFinite(g.x) && Number.isFinite(g.z)) {
              const yaw = (ng && Number.isFinite(ng.x)) ? Math.atan2(ng.x - g.x, ng.z - g.z) : 0;
              taxi.body.setTranslation({ x: g.x, y: 1.2, z: g.z }, true);
              taxi.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
              taxi.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
              taxi.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
              if (taxi.syncVisual) taxi.syncVisual();
              if (hud && hud.toast) hud.toast('رجّعتك على خط المسار — كمّل', 2400, 'warn', 'stuckfull');
              placed = true;
            }
          }
        } catch (e) {}
        if (!placed) { try { if (rescue) { rescue.rescue('manual'); if (hud && hud.toast) hud.toast('رجّعتك للطريق — العربية كانت محشورة', 2400, 'warn', 'stuckfull'); } } catch (e) {} }
        return;
      }
    }
    /* b860 (مينا): غاز مضغوط والسرعة صفر من غير أي تفسير — نقول للاعب إن الحل ريفرس. */
    /* b871 (المالك): اللعبة عندها أصلًا لافتة زنقة ثابتة في الـHUD («دوس فرامل وارجع لورا»)
       من rescue.js — ظهرت في الفحص الحي عند الزنقة. مفيش داعي لعنصر تاني فوقها. */
    if (stuckT < 3) return;
    stuckT = 0;
    const nowMs = Date.now();
    if (nowMs - stuckLastAt < 2500) return;
    stuckLastAt = nowMs;
    const p = taxi.root.position;
    let hx = 0, hz = -1;
    try { const r = taxi.body.rotation(); const yaw = Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.z * r.z)); hx = Math.sin(yaw); hz = Math.cos(yaw); } catch (e) {}
    /* reset() بيرجّع العربية لنقطة السبون — مينفعش هنا. تحريك مباشر للجسم */
    taxi.body.setTranslation({ x: p.x - hx * 0.5, y: 1.2, z: p.z - hz * 0.5 }, true);
    taxi.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    if (taxi.syncVisual) taxi.syncVisual();
    /* b850 (مينا): «اتنقلت ورا شوية عشان تطلع من الزاوية» جملة مش مفهومة. بقى أمر واضح
       بالمتر والاتجاه. */
    /* b1177: لو النزحة اتعادت خلال ١٢ ثانية، معناها إن الرجوع نص متر مش مخرج —
       الرسالة بتبقى المخرج اللى بيشتغل: استعادة العربية من القائمة. */
    const repeatNudge = (nowMs - nudgePrevAt) < 12000;
    nudgePrevAt = nowMs;
    if (hud && hud.toast) hud.toast(repeatNudge
      ? (isEn() ? 'Stuck? Recover the car from the menu (\u2630)' : 'محشور؟ استعادة العربية من القائمة (\u2630)')
      : 'رجّعتك نص متر — دوس بنزين وكمّل', 1800, 'warn', 'stuck');
  } catch (e) {}
}

/* b817 (الإدارة): السواقة على الرصيف كانت ببلاش — ٦٥ كم/س على الرصيف من غير أي إشارة.
   مفيش غرامة (قرار المالك)، بس نفس سلوك «رجّعتك للطريق»: تحذير أول ما تطلع،
   ولو فضلت على الرصيف ٦ ثواني بنرجّعك للطريق زي الإنقاذ العادي. */
let kerbStuckT = 0, kerbOffT = 0, kerbWarnAt = -1e9, stuckHintShown = false, boundsWarnAt = -1e9;
function offRoadway(x, z) {
  try {
    let best = null;
    for (const st of STREETS) {
      const lat = Math.abs((st.axis === 'z' ? x : z) - st.c);
      const along = (st.axis === 'z' ? z : x);
      const half = (st.w || 9) / 2;
      if (st.from != null && (along < st.from - 2 || along > st.to + 2)) continue;
      if (!best || lat - half < best) best = lat - half;
    }
    return best != null && best > 0.9;   // بره الطريق بأكتر من ٠٫٩ م = على الرصيف
  } catch (e) { return false; }
}
function kerbWatch(dt) {
  try {
    const p = taxi && taxi.root ? taxi.root.position : null;
    const sp = taxi && taxi.speed ? Math.abs(taxi.speed) : 0;
    if (!p || sp < 4.2) { kerbOffT = 0; return; }        // أقل من ١٥ كم/س مش سواقة على الرصيف
    if (!offRoadway(p.x, p.z)) { kerbOffT = 0; return; }
    kerbOffT += dt;
    const nowMs = Date.now();
    if (kerbOffT > 1.2 && nowMs - kerbWarnAt > 8000) {
      kerbWarnAt = nowMs;
      /* b917 (مينا): البانر كان بيفضل ظاهر طول ما العربية بره الطريق (٨٠ ث متواصلة).
         بقى يختفي لوحده بعد ٣ ث، ومش بيرجع قبل ٨ ث. */
      if (hud && hud.toast) hud.toast('إنت على الرصيف — ارجع للطريق', 3000, 'warn', 'kerbdrive');
    }
    /* b859 (مينا): لو العربية واقفة على الرصيف (أقل من ٥ كم/س) ثانيتين — رجوع فوري،
       مش استنى ٦ ثواني حركة. ده كان بيخلي اللعبة تقف عند أول تقاطع. */
    let spNow = 0;
    try { spNow = Math.abs(taxi && taxi.speed ? taxi.speed : 0) * 3.6; } catch (e) {}
    if (spNow < 3) kerbStuckT += dt; else kerbStuckT = 0;
    /* b877 (مينا/المالك): ده كان بيرجّع العربية لنص الشارع (z=−360) ويثبّت اتجاهها 90°
       كل ما تلمس رصيف عند تقاطع — فمستحيل تسيب الشارع وتوصل بوابة تانية.
       بقى: **الرجوع بس لما العربية تكون واقفة فعلًا** (أقل من ٣ كم/س) لمدة ٤ ثواني متواصلة.
       أي حركة (حتى ٤ كم/س) بتصفّر العدّاد — فاللف والمناورة على الرصيف مسموحين. */
    if (kerbOffT > 6 && spNow < 3 || kerbStuckT >= 8) {
      kerbOffT = 0; kerbStuckT = 0;
      if (rescue) rescue.rescue('manual'); else { try { taxi.reset(); } catch (e) {} }
      if (hud && hud.toast) hud.toast('رجّعتك للطريق', 2400, 'warn', 'kerbback');
    }
  } catch (e) {}
}

/* b815: أي واجهة بتحجب اللعب (بانل ⚙ أو شاشة كاملة) → الزمن يقف */
function uiFrozen() {
  try {
    if (hud && hud.panelOpen && hud.panelOpen()) return true;
    if (screens && screens.isOpen && screens.isOpen()) return true;
    const el = document.getElementById('screen');
    if (el && !el.hidden) return true;
    const panel = document.getElementById('panel');
    if (panel && !panel.hidden) return true;
  } catch (e) {}
  return false;
}
/* b1127 (الإدارة): عدّاد المشوار وصبر الراكب كانوا بيتجمّدوا كل ما بانل الزباين يفتح
   (uiFrozen بيعد البانل شاشة)، فالوقت كان بيمشي بس والعربية ماشية والبانل مقفول.
   الشاشات المودالية بس هي اللي بتوقّف العدّاد — البانل الجانبي مش منها. */
function jobsClockFrozen() {
  try {
    if (screens && screens.isOpen && screens.isOpen()) return true;
    const el = document.getElementById('screen');
    if (el && !el.hidden) return true;
    const panel = document.getElementById('panel');
    if (panel && !panel.hidden) return true;
  } catch (e) {}
  return false;
}

function startStoryMode(){
  if(!story)return;
  if(race&&race.state()!=='idle')race.stop();
  story.startNext();
}
let qaPaused = false;
/* b362: التاب المخفي مش كان بيوقف اللعبة. rAF بيتخنق لثانية في الفريم، فسقف الـdt
   (٠.٢٥ث للمحاكاة) بيخلي العربية تتحرك ربع السرعة، بينما عدّاد السباق بياخد سقفه
   هو (١.٠ث) ويمشي بالوقت الحقيقي — يعني اللاعب برّه اللعبة والعدّاد شغال والنتيجة
   والجايزة بتتأثر. بقى الخروج من التاب = وقفة كاملة زي أي مودال. */
let docHidden = false;
// الزوم باللمس مسموح في الشاشات (اللوبي/الإعدادات/التحكم/عن اللعبة) ومقفول جوّه السواقة،
// لأن زوم الصفحة بيبعّد الـHUD عن الكانفس واللاعب مش هيعرف يسوق.
let zoomAllowed = null;
const ZOOM_META = {
  on: 'width=device-width,initial-scale=1,maximum-scale=3,viewport-fit=cover',        // القوائم: تكبير لحد 3× وبس
  off: 'width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover'
};
// كتابة الميتا مش كفاية لما الصفحة متزوّمة فعلًا: الزوم الحالي بيفضل شغال ومفيش
// إعادة تقييم للفيو بورت. فبنستبدل عنصر الميتا نفسه (ده اللي بيجبر إعادة التقييم)
// وبنقرأ layout بعدها، وبنشوف visualViewport.scale رجع 1 فعلًا ولا لأ.
function applyViewportMeta(content) {
  const head = document.head || document.documentElement;
  const m = document.createElement('meta');
  m.setAttribute('name', 'viewport');
  m.setAttribute('content', content);
  const old = document.querySelector('meta[name="viewport"]');
  if (old && old.parentNode) old.parentNode.replaceChild(m, old); else head.appendChild(m);
  void document.documentElement.offsetWidth;   // فرض layout عشان التغيير يتطبق
  return m;
}
function zoomDomOk(on) {
  const m = document.querySelector('meta[name="viewport"]');
  return !!m && m.getAttribute('content') === (on ? ZOOM_META.on : ZOOM_META.off)
    && document.body.classList.contains('zoomok') === on
    && document.documentElement.style.touchAction === (on ? 'pinch-zoom' : 'none');
}
// الزوم لازم يرجع 1 مع دخول السواقة، مهما كانت الشاشة اللي قبلها كانت متزوّمة.
// بنقيس على visualViewport مش على نص الميتا، وبنجرّب تاني لو ما رجعش.
let zoomRetry = 0;
function assertZoomLocked() {
  const vv = window.visualViewport;
  if (!vv || !(vv.scale > 1.01) || zoomRetry >= 4) return;
  zoomRetry++;
  setTimeout(() => {
    const v2 = window.visualViewport;
    if (!v2 || !(v2.scale > 1.01)) { zoomRetry = 0; return; }
    applyViewportMeta(ZOOM_META.off);
    const old = document.querySelector('meta[name="viewport"]');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    applyViewportMeta(ZOOM_META.off);
    void document.body.offsetHeight;
    assertZoomLocked();
  }, 70);
}
/* b428 (مراجعة كلود ٥:١٥): كل فتح/قفل قائمة كان بيعمل layout إجباري — استبدال
   <meta viewport> + قراءة offsetWidth + كتابة touch-action على كل زرار في الصفحة،
   في نفس فريم بداية الحركة. بقى: استايل واحد بيتعمل مرة، والميتا بتتعدّل مش بتتبدّل،
   ومفيش أي لمس للأزرار. */
let zoomStyleDone = false;
function ensureZoomStyle() {
  if (zoomStyleDone) return; zoomStyleDone = true;
  const st = document.createElement('style');
  st.textContent = 'body.zoomok button,body.zoomok .k,body.zoomok [data-mode]{touch-action:manipulation!important}'
    + 'body:not(.zoomok) button,body:not(.zoomok) .k,body:not(.zoomok) [data-mode]{touch-action:none!important}';
  (document.head || document.documentElement).appendChild(st);
}
function setZoomable(on, force) {
  if (!force && zoomAllowed === on && zoomDomOk(on)) return;
  zoomAllowed = on;
  try {
    ensureZoomStyle();
    const want = on ? ZOOM_META.on : ZOOM_META.off;
    const vv = window.visualViewport, zoomed = !!(vv && vv.scale > 1.01);
    const cur = document.querySelector('meta[name="viewport"]');
    if (zoomed || !cur) applyViewportMeta(want);
    else if (cur.getAttribute('content') !== want) cur.setAttribute('content', want);
    document.body.classList.toggle('zoomok', on);
    const ta = on ? 'pinch-zoom' : 'none';
    for (const el of [document.documentElement, document.body, document.getElementById('game')]) {
      if (el && el.style.touchAction !== ta) el.style.touchAction = ta;
    }
    if (!on) assertZoomLocked();
  } catch (e) {}
}
function isPaused() { return docHidden || qaPaused || modalList().some((l) => l.pauses !== false && l.on()); }
/* b369: بدء سباق وسط مشوار كان بيعمل teleport للعربية ٢٠٠+ متر ويجمّد العدّاد،
   فاللاعب يرجع يلاقي نفسه بعيد عن نقطة النزول. السباق مش بيبدأ غير في الفاضي. */

/* b375: «الرئيسية» في نص سباق كانت بتفتح اللوبي على طول من غير تحذير والعدّاد بيكمل ورا.
   بقى فيه تأكيد صريح، واللعبة بتوقف وهو مفتوح، والاختيار «اخرج» بيلغي السباق فورًا. */
let raceExitEl = null;
function hideRaceExit() { if (raceExitEl) { raceExitEl.hidden = true; raceExitEl.style.display = 'none'; } }
/* b906: شرح السباق — مرة واحدة في حياة اللاعب. */
function showRaceTut() {
  try { window.__ct4TutCalls = (window.__ct4TutCalls || 0) + 1; } catch (e) {}
  try { if (localStorage.getItem('ct4.racetut')) return; } catch (e) {}
  if (document.getElementById('raceTut')) return;
  const el = document.createElement('div');
  el.id = 'raceTut';
  el.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:176px;z-index:8500;max-width:330px;width:calc(100% - 40px);background:#0b141d;border:1px solid #2b4a63;border-radius:14px;padding:12px 14px;color:#e6f1fa;font:600 13.5px/1.7 Cairo,system-ui;pointer-events:none;text-align:right;';
  el.innerHTML = '<div style="font-weight:800;margin-bottom:6px">' + (isEn() ? 'How the race works' : 'إزاي السباق بيمشي') + '</div>'
    + '<div>' + (isEn() ? '1 · Pass the gates in order' : '1 · عدّي البوابات بالترتيب') + '</div>'
    + '<div>' + (isEn() ? '2 · The arrow points to the next gate' : '2 · السهم بيوديك على البوابة الجاية') + '</div>'
    + '<div>' + (isEn() ? '3 · Hitting walls adds damage' : '3 · خبطة الحيطة بتزوّد الضرر') + '</div>'
    + '<button id="raceTutOk" style="pointer-events:auto;margin-top:10px;padding:8px 16px;border-radius:10px;border:1px solid #1f6b46;background:#0f2a1e;color:#9cf0c4;font:inherit;font-weight:800;cursor:pointer">' + (isEn() ? 'Got it' : 'فهمت') + '</button>';
  document.body.appendChild(el);
  try { window.__ct4TutLog = (window.__ct4TutLog || []); window.__ct4TutLog.push('created@' + Math.round(performance.now())); } catch (e) {}
  const done = (why) => { try { window.__ct4TutLog.push('removed:' + why + '@' + Math.round(performance.now())); } catch (e) {} try { localStorage.setItem('ct4.racetut', '1'); } catch (e) {} try { el.remove(); } catch (e) {} };
  el.querySelector('#raceTutOk').addEventListener('click', () => done('click'));
  /* b909 (مينا): كان بيختفي لوحده بعد ٢٠ ث قبل ما اللاعب يقراه. بقى يفضل لحد
     «فهمت» أو لحد ما اللاعب يبدأ يسوق (سرعة > ٣ كم/س) — مش بالوقت. */
  window.__ct4TutDone = done;
}
/* b900: زرار «إنهاء السباق» بيظهر بس لو اللاعب واقف ٤٥ ث — مفيش قفل أوتوماتيكي. */
let endRaceBtn = null;
function showEndRaceBtn() {
  if (!endRaceBtn) {
    const b = document.createElement('button');
    b.id = 'endRaceBtn';
    b.textContent = isEn() ? 'Exit race' : 'اطلع من السباق';
    b.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:18px;z-index:8600;padding:10px 18px;border-radius:12px;border:1px solid #7a2f2f;background:#2a1518;color:#ffb4b4;font:inherit;font-size:14px;display:none;';
    b.addEventListener('click', () => { try { hideEndRaceBtn(); if (race) race.stop(); } catch (e) {} if (lobby) lobby.open(); });
    document.body.appendChild(b);
    endRaceBtn = b;
  }
  endRaceBtn.style.display = 'block';
}
function hideEndRaceBtn() { if (endRaceBtn) endRaceBtn.style.display = 'none'; }
function showRaceExit() {
  if (!raceExitEl) {
    const el = document.createElement('div');
    el.id = 'raceExit';
    el.hidden = true;
    el.style.cssText = 'position:fixed;inset:0;z-index:9000;display:none;align-items:center;justify-content:center;background:rgba(4,8,12,.72);padding:20px;';
    el.innerHTML = '<div style="max-width:340px;width:100%;background:#101820;border:1px solid #24405a;border-radius:16px;padding:18px 16px;text-align:center;color:#e8f2fb;font-family:inherit">'
      + '<p style="margin:0 0 14px;font-size:15px;line-height:1.6">' + (isEn() ? 'You are mid-race. Quit and lose this attempt?' : 'إنت في نصّ سباق — هتخرج وتخسر المحاولة؟') + '</p>'
      + '<div style="display:flex;gap:10px">'
      + '<button data-act="yes" style="flex:1;padding:12px;border-radius:12px;border:1px solid #7a2f2f;background:#2a1518;color:#ffb4b4;font:inherit;font-size:14px">' + (isEn() ? 'Quit' : 'اخرج') + '</button>'
      + '<button data-act="no" style="flex:1;padding:12px;border-radius:12px;border:1px solid #1f6b46;background:#0f2a1e;color:#9cf0c4;font:inherit;font-size:14px">' + (isEn() ? 'Keep racing' : 'كمّل السباق') + '</button></div></div>';
    el.addEventListener('click', (ev) => {
      const b = ev.target && ev.target.closest ? ev.target.closest('button') : null;
      if (!b) return;
      const act = b.getAttribute('data-act');
      hideRaceExit();
      if (act === 'yes') { try { if (race) race.stop(); } catch (e) {} if (lobby) lobby.open(); }
    });
    document.body.appendChild(el);
    raceExitEl = el;
  }
  raceExitEl.hidden = false; raceExitEl.style.display = 'flex';
}
function goLobby() {
  try { if (race && race.state && race.state() !== 'idle') { showRaceExit(); return; } } catch (e) {}
  if (lobby) lobby.open();
}
/* b472 (المالك): «بدخل الجراج والورشة ومش بعرف ارجع القائمة الرئيسية تاني ليه؟ صلح الانتقال بين القوائم».
   القائمة الرئيسية (اللوبي) كان ليها طريق واحد بس: زرار جوّه قايمة الوقفة. أي شاشة تانية
   (جراج/ورشة/معرض/تحديات/خريطة كبيرة/نتيجة سباق) كانت بتقفل على السواقة. الدالة دي
   هي الطريق الواحد اللي كل الشاشات بتنده عليه: تقفل كل الطبقات المفتوحة وتفتح اللوبي.
   السباق مستثنى — goLobby بيسأل الأول لو اللاعب في نص سباق. */
let metaFromLobby = false;
function goMainMenu() {
  for (const l of modalList()) {
    if (l.n === 'lobby' || l.n === 'race' || l.n === 'raceExit') continue;
    try { if (l.on()) l.close(); } catch (e) {}
  }
  goLobby();
}
/* b833 (المالك): «استعادة العربية» — جوّه السباق: مكان + تصفير الضرر (السباق مش عقاب).
   برّه السباق: مكان بس والضرر يفضل — عشان ما يبقاش فيه «امشي على الرصيف وصلّح ببلاش».
   الزرارين (القايمة ورسالة التعليق) بيمشوا على نفس القاعدة. */
function restoreCar() {
  /* b844 (مينا): «استعادة العربية» جوّه السباق (عد تنازلي أو جري) كانت بتنادي الإنقاذ اللي
     بينادي onReset → race.noteReset → السباق بيتلغي (state=idle) وتطلع توست الورشة.
     جوّه السباق مفيش استعادة خالص: نزحة نص متر + تصفير ضرر، والعربية تفضل في السباق. */
  let st = 'idle';
  try { st = (race && race.state) ? race.state() : 'idle'; } catch (e) {}
  if (st === 'count' || st === 'run') {
    try {
      const p = taxi.root.position;
      const r = taxi.body.rotation();
      const ry = 2 * Math.atan2(r.y, r.w);
      taxi.body.setTranslation({ x: p.x - Math.sin(ry) * 0.5, y: (p.y || 1.2), z: p.z - Math.cos(ry) * 0.5 }, true);
      taxi.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      taxi.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      if (taxi.syncVisual) taxi.syncVisual();
    } catch (e) {}
    try {
      if (eco && eco.state && eco.state().dmg > 0) {
        eco.workshopRepair();
        if (hud && hud.toast) hud.toast('الضرر اتصفّر — كمّل السباق', 2400, 'warn', 'racedmg');
      }
    } catch (e) {}
    return;
  }
  try { if (rescue) rescue.rescue('manual'); else { try { taxi.reset(); } catch (e) {} } } catch (e) {}
}

function startRace(laps) {
  /* b375: الضغط على «سباق» وانت في سباق كان بيعيد التشغيل من الأول (العدّاد يرجع ٠:٠٠).
     بقى إلغاء صريح — ضغطة تانية تخرج من السباق. */
  try {
    const rst = race && race.state ? race.state() : 'idle';
    /* b382: بعد شاشة النتيجة (done) الضغط على «سباق» كان بيعتبره إلغاء — فاللاعب لازم
       يعمل ريفريش عشان يسابق تاني. دلوقتي done = سباق جديد نضيف، والإلغاء للجاري بس. */
    if (rst === 'count' || rst === 'run') {
      race.stop();
      try { hud.toast(isEn() ? 'Race cancelled' : 'السباق اتلغى', 2200, 'info'); } catch (e) {}
      return false;
    }
    if (rst === 'done') race.stop();
  } catch (e) {}
  try {
    const st = jobs && jobs.state ? jobs.state().state : 'idle';
    if (chals && chals.active && chals.active()) { try { chals.stop(); } catch (e) {} }   // b374: السباق بيلغي التحدي بدل ما يتنافسوا على نفس الشارع
    if (st !== 'idle') {
      try { hud.toast(isEn() ? 'Finish the current trip first — the race is on the circuit' : 'خلّص المشوار الأول — السباق على الحلبة', 3000, 'warn'); } catch (e) {}
      return false;
    }
  } catch (e) {}
  if (race) race.start(laps || 1);
  /* b907 (الإدارة): الشرح ما يظهرش قبل ما عدّاد ٣-٢-١ يخلص — كان بيقع فوق الميني ماب
     وفوق العدّاد في أول ٣ ثواني. بيتنادى من الحلقة أول ما السباق يبقى 'run'. */
  raceTutPending = true;
  /* b890 (مينا): الحيطة المجهولة (٠٫٥×١٫٢×٢٤ م) بتظهر **مع بداية السباق** — عند (370.6,−144)
     كانت بتزنق العربية ٢٠ ثانية. بنشيل المجهول اللي جوه الشارع بعد ما السباق يبدأ كمان. */
  try { setTimeout(() => { try { window.__ct4ClearStreetColliders && window.__ct4ClearStreetColliders(); } catch (e) {} }, 60); } catch (e) {}
  return true;
}
try {
  document.addEventListener('visibilitychange', () => {
    docHidden = !!document.hidden;
    /* رجوع التاب: المرجع بتاع عدّاد السباق لازم يتصفّر قبل أول فريم، وإلا الفرق
       بينه وبين الفريم اللي فات يبقى مدة الغياب كلها والسقف بيقصّه على ثانية. */
    if (!docHidden && race && race.syncClock) { try { race.syncClock(); } catch (e) {} }
    /* b379: عدّاد التحدي كان بياخد +١ ثانية كل رجوع من الخلفية لأنه ماكانش بيتصفّر هنا. */
    try { clockSetPaused(docHidden || isPaused()); } catch (e) {}   // b383: نفس الساعة قبل أول فريم بعد الرجوع
    if (!docHidden && chals && chals.syncClock) { try { chals.syncClock(); } catch (e) {} }
    if (!docHidden && audio && audio.resume) { try { audio.resume(); } catch (e) {} }   // b379: الصوت بعد أي وقفة
  });
} catch (e) {}
// الزوم مسموح على أي شاشة قوائم: أي مودال مفتوح (حتى اللي مابيوقفش اللعبة زي شاشة السباق)
// أو لوحة الإعدادات. الخريطة الكبيرة مستثناة لأن عندها pinch خاص بيها للخريطة نفسها.
function zoomMenuOpen() {
  // الخريطة الكبيرة عندها pinch خاص بيها للخريطة نفسها — صفحة الزوم بتعارضه
  if (map && map.isBig && map.isBig()) return false;
  if (isPaused()) return true;
  const skip = { map: 1 };
  if (modalList().some((l) => l.on() && !skip[l.n])) return true;
  return !!(hud && hud.panelOpen && hud.panelOpen());
}
// سواقة أوتوماتيك للفحص بس (?qa=1): بتستخدم نفس مدخلات اللاعب والفيزيا نفسها.
let autoOn = false;
function qaActive(){return QA_REQUESTED;}
function autoPilot(inp) {
  // خلص المشوار؟ السواقة الأوتوماتيك بتقف لوحدها — مش هتلعب بدل اللاعب بعد الكارت
  const jst = jobs && jobs.state ? jobs.state().state : null;
  if (jst !== 'pickup' && jst !== 'drop') { autoOn = false; inp.throttle = 0; inp.brake = 1; inp.steer = 0; return; }
  const g = jobs && jobs.goal ? jobs.goal() : null;
  if (!g) { inp.throttle = 0; inp.brake = 1; inp.steer = 0; return; }
  const p = taxi.root.position;
  const dx = g.x - p.x, dz = g.z - p.z, d = Math.hypot(dx, dz);
  const q = taxi.root.rotationQuaternion;
  const yaw = q ? Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z)) : taxi.root.rotation.y;
  const e = ((Math.atan2(dx, dz) - yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const ae = Math.abs(e);
  inp.steer = Math.max(-1, Math.min(1, e * 1.6));
  const spd = Math.abs(taxi.speed || 0);
  // سرعة الاقتراب من الفرملة: بتقف على بعد ~٢ م من الهدف مش ١٥ م
  let target = Math.min(9, Math.sqrt(2 * 2.6 * Math.max(0, d - 2)));
  // الهدف ورا العربية أو جنبها بزاوية كبيرة: بنلف بسرعة صغيرة بدل ما نحرق السرعة
  // بالدركسيون على الآخر ونقف مكاننا (كان بيحصل على ٤ إطارات/ث)
  if (ae > 1.2) target = Math.min(target, ae > 2.0 ? 2.2 : 3.2);
  inp.throttle = spd < target - 0.4 ? 1 : 0;
  inp.brake = (spd > target + 0.8 || (d < 4 && ae < 0.9 && spd > 1.0)) ? 1 : 0;
  inp.handbrake = false; inp.turbo = false;
}
// لو الـWebGL context ضاع: رسالة عربية وزرار إعادة تحميل بدل شاشة فاضية وأخطاء خام
try {
  const cv0 = document.querySelector('canvas');
  // فلاجات الفحص بتتشال من اللينك بعد ما تخدم غرضها — الريلود ميرجّعش وضع الاختبار
  const QA_FLAGS = ['losttest', 'qa', 'qatest', 'dctest', 'shopdetail', 'pedprobe', 'kerbprobe', 'stationprobe',
    'destguard', 'fares', 'faretest', 'triprun', 'missionbounds', 'resetmission', 'pedshot', 'fpsprobe', 'shot',
    'stackprobe', 'escprobe', 'pocketprobe', 'rescueprobe', 'resetprobe', 'latetest', 'near', 'pickat',
    'blocksat', 'camprobe', 'radiusat', 'radiushold', 'scrubtest', 'turntrace', 'turnroll', 'dumpsign',
    'signaudit', 'topspeed', 'gastrace', 'braketrace', 'revtrace', 'revstab', 'revlunge', 'gradetable',
    'diveprobe', 'boardtest', 'cleanstoptest', 'steertest', 'reversetest', 'speedtest', 'turbotest',
    'rescuetest', 'streettest', 'pickuptest', 'audiotest', 'boundstest', 'stationtest', 'fliptest',
    'dcbreak', 'padtest', 'streetlookup', 'findmesh', 'collidertest', 'freefueltest', 'handbraketest',
    'garagetest', 'pedtest', 'braketest', 'acclive', 'pavement', 'slowkerb', 'slowflip', 'kerbflip', 'destlog', 'towprobe', 'islandprobe', 'fineprobe', 'triplife', 'lostfake', 'place', 'at'];
  const cleanHref = () => {
    try {
      const u = new URL(location.href); let ch = false;
      for (const k of QA_FLAGS) if (u.searchParams.has(k)) { u.searchParams.delete(k); ch = true; }
      return ch ? u.pathname + (u.search || '') + (u.hash || '') : null;
    } catch (e) { return null; }
  };
  if(__CT4_QA_BUILD__&&QA_REQUESTED)window.__ct4clean = () => {
    const h = cleanHref();
    if (h) { try { history.replaceState(null, '', h); } catch (e) {} }
    try { document.documentElement.dataset.ct4url = location.search; } catch (e) {}
  };
  // الكونتكست بيتأكد الأول: شاشة الفريمات البطيئة مش ضياع كونتكست
  const ctxLostNow = () => {
    try {
      const gl = (engine && engine._gl) || (cv0 && (cv0.getContext('webgl2') || cv0.getContext('webgl')));
      if (gl && typeof gl.isContextLost === 'function') return gl.isContextLost();
    } catch (e) {}
    return false;
  };
  const showLost = () => {
    if (document.getElementById('ct4lost')) return;
    if (!ctxLostNow()) return;
    const d = document.createElement('div');
    d.id = 'ct4lost';
    d.style.cssText = 'position:fixed;inset:0;z-index:200;background:#06141a;color:#eaf2f5;display:flex;' +
      'flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;' +
      'font-family:system-ui,Tahoma,sans-serif;direction:rtl;padding:24px';
    d.style.direction = isEn() ? 'ltr' : 'rtl';
    d.innerHTML = (isEn()
      ? '<div style="font-size:20px;font-weight:800">Rendering stopped</div>' +
        '<div style="font-size:15px;color:#9DB2BA;max-width:320px;line-height:1.6">This happens when the browser loses the graphics context (too many tabs or low memory). Press the button to get back to your trip.</div>' +
        '<button id="ct4lostBtn" style="background:#FFC800;color:#10202a;border:0;border-radius:14px;padding:13px 26px;font:800 16px system-ui,Tahoma">Reload</button>'
      : '<div style="font-size:20px;font-weight:800">الرسم في المتصفح وقف</div>' +
        '<div style="font-size:15px;color:#9DB2BA;max-width:320px;line-height:1.6">ده بيحصل لو المتصفح ضيّع كرت الشاشة (تاب كتير مفتوح أو ذاكرة قليلة). اضغط الزرار وهترجع للمشوار.</div>' +
        '<button id="ct4lostBtn" style="background:#FFC800;color:#10202a;border:0;border-radius:14px;padding:13px 26px;font:800 16px system-ui,Tahoma">إعادة تحميل</button>');
    document.body.appendChild(d);
    // لو الكونتكست رجع (Babylon بيرجّعه لوحده) الشاشة بتتشال — ضياع مؤقت مش موت اللعبة
    let n = 0;
    const w = setInterval(() => { n++; if (!ctxLostNow()) { clearInterval(w); const e = document.getElementById('ct4lost'); if (e) e.remove(); } else if (n > 60) clearInterval(w); }, 500);
    const b = d.querySelector('#ct4lostBtn');
    if (b) b.addEventListener('click', () => location.reload());   // الفلاجات بتفضل زي ما هي
  };
  if (cv0) cv0.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (ctxLostNow()) showLost();
    else setTimeout(() => { if (ctxLostNow()) showLost(); }, 900);   // مش ضياع حقيقي: منعرضش
  });
  // اختبار: ?losttest=1 بيفقد الـcontext صناعيًا عشان نتأكد إن الرسالة بتظهر
  try {
    if (QA_REQUESTED && new URLSearchParams(location.search).has('losttest')) {
      setTimeout(() => {
        try {
          const gl = cv0 && (cv0.getContext('webgl2') || cv0.getContext('webgl'));
          const ext = gl && gl.getExtension('WEBGL_lose_context');
          if (ext) ext.loseContext();
        } catch (e) {}
      }, 1500);
    }
  } catch (e) {}
  addEventListener('webglcontextrestored', () => { const e = document.getElementById('ct4lost'); if (e) e.remove(); }, true);
  if (cv0) cv0.addEventListener('webglcontextrestored', () => { const e = document.getElementById('ct4lost'); if (e) e.remove(); });
  addEventListener('webglcontextlost', (e) => {
    if (e && e.target && cv0 && e.target !== cv0) return;   // كانفاس تاني مش كانفاس اللعبة
    setTimeout(() => { if (ctxLostNow()) showLost(); }, 900);
  }, true);
} catch (e) {}
let padOn = false, padMesh = null;
// تشخيص (QA فقط): أي update بيرمي، اسمه يتطبع قبل ما الإيرور يطلع — على مستوى الموديول عشان كل المستدعين يشوفوه
/* b445: قياس كل نظام على حدة. performance.now() مرتين لكل نظام (~١٢ نظام = ~٣ ميكروثانية
   في الفريم) مقابل إننا نعرف مين اللي بياكل الوقت على تليفون حقيقي.
   الأرقام دي بتظهر في الشريط التشخيصي وبتتقري بـ__ct4.perfSystems(). */
const SYS = Object.create(null);
let physStepsLast = 0, fpsEma = 0;
let sysFrameTop = '', sysFrameTopMs = 0;          // أكبر نظام في الفريم الحالي
const HITCHES = [];                                // فريمات > 80ms: مين كان السبب
let _heapPrev = 0;                                 // b445: حجم الـheap في الفريم اللي فات (كشف GC)
function sysAdd(name, ms) {
  let r = SYS[name];
  if (!r) r = SYS[name] = { ema: ms, max: 0, last: 0 };
  r.last = ms;
  r.ema = r.ema ? r.ema * 0.88 + ms * 0.12 : ms;
  if (ms > r.max) r.max = ms;
  if (ms > sysFrameTopMs) { sysFrameTopMs = ms; sysFrameTop = name; }
}
const upd = (n, f) => {
  const t0 = performance.now();
  if (!__CT4_QA_BUILD__) { try { return f(); } finally { sysAdd(n, performance.now() - t0); } }
  try { return f(); } catch (e) { try { console.error('[UPDATE_FAIL] ' + n + ' :: ' + (e && e.message)); } catch (_) {} throw e; } finally { sysAdd(n, performance.now() - t0); }
};
/* b988 (الإدارة): تقييم الـactive meshes بيمشي على كل ميش في المشهد كل فريم عشان يقرر
   مين بيتحرك/بيترسم — بنقيسه كمرحلة لوحده عشان نعرف هو اللي بياكل الوقت ولا لأ. */
try {
  let _amT = 0;
  scene.onBeforeActiveMeshesEvaluationObservable.add(() => { _amT = performance.now(); });
  scene.onAfterActiveMeshesEvaluationObservable.add(() => { if (_amT) sysAdd('activeMeshes', performance.now() - _amT); _amT = 0; });
} catch (e) {}
let qaSkipRender = false;
let guideAcc = 0;
let physicsTime = 0, groundColliderHandle;
// b322: سجل التوقفات الميتة (هبوط > ٣٠ كم/س في خطوة واحدة)
const deadStops = [];
// أسطح مش عوائق: أي تلامس معاها ميطلعش ضرر (b320)
const HARMLESS_CONTACT = /ground|kerb|curb|sidewalk|pavement|road|plaza (island|ramp|apron)|marking|paint stripe/i;
let turboWas = false;
function doHorn() {
  if (!audio) return;
  audio.horn();
  try {
    const p = taxi.root.position;
    if (peds && peds.near && peds.near(p.x, p.z, 16) > 0) audio.babble('shout');
  } catch (e) {}
}
// الصوت/الراديو من الكيبورد: بنحدّث زرار الـHUD معاهم عشان الشاشة متكدبش على اللاعب
function toggleMute() {
  if (!audio) return false;
  const s0 = audio.state();
  audio.setMute(!s0.mute);
  if (hud && hud.setMuted) hud.setMuted(!s0.mute);
  return !s0.mute;
}
/* b342: لو ملف الإعداد فيه تراكات، الراديو بيبقى ملفات (والإجرائي بيتقفل)؛
   غير كده كل حاجة زي ما كانت بالحرف. */
function fileRadioOn() { try { return !!(radio && radio.list().length); } catch (e) { return false; } }
function toggleRadioKey() {
  if (!audio) return false;
  if (fileRadioOn()) {
    const st = radio.state();
    const on = radio.setEnabled(!st.on);
    if (on) audio.setRadioOn(false);          // مفيش مصدرين شغالين مع بعض
    if (hud && hud.setRadio) hud.setRadio(on ? (radio.state().title || '') : '', !!on);
    return !!on;
  }
  const on = audio.toggleRadio();
  if (hud && hud.setRadio) hud.setRadio(audio.state().stationName, !!on);
  return !!on;
}
function nextStationKey() {
  if (!audio) return '';
  let n = '';
  if (fileRadioOn()) {
    n = radio.next() || radio.state().title || '';
    if (hud && hud.setRadio) hud.setRadio(n, true);
  } else {
    n = audio.nextStation() || audio.state().stationName || '';
    if (hud && hud.setRadio) hud.setRadio(n, true);
  }
  /* b1127 (الإدارة): الزرار كان بيغيّر محطة الراديو من غير أى أثر ملموس على الشاشة —
     اللاعب يضغط ومفيش اسم ولا رسالة. بقى اسم المحطة الجاية يطلع توست،
     والزرار نفسه يعرض المحطة الحالية بدل ما يفضل «محطة راديو» ثابت. */
  if (n && hud && hud.toast) {
    hud.toast(isEn() ? ('Next station · ' + n) : ('المحطة الجاية · ' + n), 2600, 'good', 'station');
  }
  if (hud && hud.setStationLabel) hud.setStationLabel(n);
  return n;
}
// فيه لوحة مفتوحة فوق اللعب؟ (جراج/تحديات/كارت نتيجة) — Esc ميفتحش الوقفة فوقها
// ---------- ستاك الشاشات ----------
// شاشة واحدة بس في المرة: أي طبقة بتفتح بتقفل اللي قبلها، وEsc بيقفل اللي فوق بس،
// واللعبة بتتوقف طول ما فيه أي طبقة مفتوحة.
function openBigMap() {
  // القفل بقى responsive جوّه onOpen بتاع الخريطة: ضيق = يقفل، واسع = جانب لجانب
  if (map) map.toggle(true);
}
/* b428: elShown بتتنادى ~٢٥ مرة في الفريم — getElementById كل مرة. بقى كاش بسيط. */
const _elCache = {};
const elShown = (id) => { let el = _elCache[id]; if (!el || !el.isConnected) el = _elCache[id] = document.getElementById(id); return !!(el && !el.hidden); };
function modalList() {
  return [
    { n: 'lobby', on: () => elShown('lobby'), close: () => lobby && lobby.close() },
    { n: 'card', on: () => !!(hud && hud.cardOpen && hud.cardOpen()), close: () => hud && hud.closeCard && hud.closeCard() },
    { n: 'map', on: () => !!(map && map.isBig && map.isBig()), close: () => map && map.toggle(false) },
    { n: 'garage', on: () => elShown('garage'), close: () => garage && garage.close() },
    { n: 'chals', on: () => elShown('chals'), close: () => chals && chals.close() },
    { n: 'raceExit', on: () => !!(raceExitEl && !raceExitEl.hidden), close: () => hideRaceExit() },
    /* b848 (مينا): فتح ☰ أثناء العد التنازلي كان بيقفل كارت السباق → race.stop() → السباق يتلغى.
       دلوقتي إغلاق الكارت مش بيلغي السباق إلا لو خلص (done). الخروج من السباق ليه زراره. */
    { n: 'race', on: () => elShown('race'), close: () => { try { const st = race && race.state ? race.state() : 'idle'; if (st === 'done') race.stop(); } catch (e) {} }, pauses: false },
    { n: 'story', on: () => elShown('dlg'), close: () => story && story.close && story.close() },
    // شاشات الميتا (جراج/ورشة/معرض/تحديات/تحدي اليوم) وبانل الزباين كانوا بره السجل،
    // فـEsc مكانش بيقفلهم وكان اللاعب يتوه لو زرار الرجوع طلع بره الشاشة.
    { n: 'meta', on: () => !!(document.querySelector('.meta-root.on')), close: () => meta && meta.close && meta.close() },
    // بانل الزباين لوحة جانبية مش مودال: ميقفش اللعبة (كان بيوقفها من غير أي لافتة)
    { n: 'pax', on: () => !!(hud && hud.paxOpen && hud.paxOpen()), close: () => hud && hud.closePax && hud.closePax(), pauses: true, hist: false },
    { n: 'screen', on: () => !!(screens && screens.isOpen && screens.isOpen()), close: () => screens && screens.close(), back: () => !!(screens && screens.back && screens.back()) }
  ];
}
let modalTop = null;
let syncMenuClass = () => {};   // بيتظبط جوه wireZoomObserver
let todBeforeNight = null;      // b481: وقت اللاعب قبل تحدي الليل
// المفتوحة دلوقتي — بترتيب: اللي فوق الأول
// أي قايمة/بانل مفتوح = خطوة في الـhistory، وزرار رجوع المتصفح يقفلها بدل ما يسيب اللعبة
let ct4MenuWasOpen = false;
// كل طبقة مفتوحة = خطوة سجل خاصة بيها، وزرار رجوع المتصفح بيقفل طبقة واحدة بس.
// المفتاح بيشمل الشاشة الداخلية (settings/controls/about، ورشة/معرض/تحديات) عشان
// التنقل جوّه نفس الطبقة يبقى خطوة كمان.
let ct4MenuStack = [], ct4PopGuard = 0, ct4BasePushed = false;
function layerKey(l) {
  if (l.n === 'screen') return 'screen:' + ((screens && screens.name && screens.name()) || '');
  if (l.n === 'meta') return 'meta:' + ((meta && meta.name && meta.name()) || '');
  return l.n;
}
function ct4PushBase() {
  if (ct4BasePushed) return;
  try { history.pushState({ ct4base: 1 }, ''); ct4BasePushed = true; } catch (e) {}
}
function syncMenuHistory() {
  ct4PushBase();
  const on = openModals();
  const keys = on.filter((l) => l.hist !== false).map(layerKey);
  // أول ما أي طبقة تفتح (انتقال من مقفول لمفتوح): نفك كل زرار مضغوط —
  // مفيش زرار يفضل في حالة ضغط من غير إصبع عليه. كل فتحة، مش أول مرة بس.
  if (on.length && !ct4MenuWasOpen) { try { globalThis.ct4ReleaseInputs && globalThis.ct4ReleaseInputs(); } catch (e) {} }
  ct4MenuWasOpen = on.length > 0;
  // طبقات اتقفلت من غير زرار الرجوع (× / Esc / زرار جوّه الشاشة): نشيل خطوتها من السجل
  for (let i = ct4MenuStack.length - 1; i >= 0; i--) {
    if (keys.indexOf(ct4MenuStack[i]) < 0) {
      // بنشيل الطبقة من الستاك بس. مفيش history.back() هنا: الرجوع غير متزامن،
      // وخلطه مع pushState في نفس الفريم بيلخبط الترتيب (وكان بيطلّع اللاعب من اللعبة).
      // سايبين الخطوة في السجل — ضغطة رجوع زيادة بتاكلها ومفيش حاجة ظاهرة بتحصل.
      ct4MenuStack.splice(i, 1);
    }
  }
  // كل طبقة جديدة (جراج/ورشة/معرض/تحديات/تايم تريلز/كارت/خريطة…) = خطوة
  for (const k of keys) {
    if (ct4MenuStack.indexOf(k) < 0) {
      ct4MenuStack.push(k);
      try { history.pushState({ ct4menu: k }, ''); } catch (e) {}
    }
  }
}
try {
  window.addEventListener('popstate', () => {
    // ده back إحنا اللي طالبينه عشان ننضّف خطوة طبقة اتقفلت — مش رجوع اللاعب
    if (ct4PopGuard > 0) { ct4PopGuard--; return; }
    const on = openModals();
    if (!on.length) { try { history.pushState({ ct4base: 1 }, ''); } catch (e) {} return; }   // مفيش طبقة: الرجوع مش بيطلّع من اللعبة
    const top = on[0];
    const k = layerKey(top);
    const i = ct4MenuStack.lastIndexOf(k);
    if (i >= 0) ct4MenuStack.splice(i, 1);        // الخطوة دي اتاكلت بالرجوع ده
    try { if (top.back && top.back()) return; } catch (e) {}
    try { top.close(); } catch (e) {}
  });
} catch (e) {}

function openModals() {
  const on = modalList().filter((l) => l.on());
  if (modalTop) on.sort((a, b) => (a.n === modalTop ? -1 : b.n === modalTop ? 1 : 0));
  return on;
}
function modalTick() {
  /* b480 (مينا): كلاس inmenu كان بيتحسب من الـDOM وبس لما عنصر من المراقَبين يتغيّر.
     مسار ☰ → الرئيسية → ادخل المدينة → ☰ → جراج → كمّل بيقفل الميتا (كلاس على
     #metaRoot، مش hidden) فمفيش mutation، والكلاس يفضل عالق: HUD و#controls
     و#bottom بيفضلوا opacity:0 وpointer-events:none — الأزرار تموت واللاعب مش بيسوق.
     بقى بيتحسب كل فريم من حالة اللعبة نفسها، مش من تغيير عنصر. */
  try { syncMenuClass(); } catch (e) {}
  try { syncMenuHistory(); } catch (e) {}
  // بانل الزباين لوحة جانبية مش طبقة: لو دخل مسابقة «طبقة واحدة» بيقفل السباق على الموبايل
  const on = modalList().filter((l) => l.on() && l.n !== 'pax');
  if (on.length > 1) {
    // آخر واحدة ظهرت هي اللي تفضل، والباقي يتقفل
    const keep = on.find((l) => l.n !== modalTop) || on[on.length - 1];
    for (const l of on) if (l !== keep) { try { l.close(); } catch (e) {} }
    modalTop = keep.n;
  } else {
    modalTop = on.length ? on[0].n : null;
  }
}
function anyOverlay() {
  for (const id of ['garage', 'chals', 'ct4card']) {
    const el = document.getElementById(id);
    if (el && !el.hidden) return true;
  }
  return false;
}
/* ---------- b303: أدوات قياس + كاب الفريمات ----------
   أدوات للفريق، مش ميزات للاعب. كلها اختيارية ومفيش أي أثر على اللعب من غيرها:
     ?ct4log=1        → يسجل ٣٦٠٠ فريم وبعدين يطبع p50/p95/p99 + عدد الـdraws في الكونسول لوحده
     window.__ct4perf.start() / .report()  → نفس الحاجة يدويًا من الكونسول
     ?ct4cap=N        → يثبت الكاب على N فريم (0 = من غير كاب) — للقياس الخام
     ?ct4aa=1 / =0    → antialias قسرًا مفتوح/مقفول (A/B على موبايل حقيقي)
   ملاحظة للقياس: مع الكاب شغال، dt_ms بيبقى ≈ طول الكاب (٤٥ → ٢٢.٢ms). الرقم اللي يهم
   في الحالة دي هو cpu_ms. عايز أقصى fps خام؟ ?ct4cap=0. */
const QP = (() => { try { return new URLSearchParams(location.search); } catch (e) { return new URLSearchParams(''); } })();
/* b429 (طلب المالك/مينا): إحساس بديل ورا فلاج للمقارنة بس — الافتراضي زي ما هو بالحرف.
   ?ct4feel=1 = توسيع أفقي في البورتريه + تسارع أعلى. */
const FEEL = QP.get('ct4feel') === '1';
let AA_ON = false;
const PERF = { on: false, dt: [], cpu: [], draws: [], cap: 3600, refresh: 0, _r: [] };
function perfPct(arr, p) {
  if (!arr.length) return 0;
  const s = arr.slice().sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];
}
function perfStart() {
  PERF.dt.length = 0; PERF.cpu.length = 0; PERF.draws.length = 0; PERF.on = true;
  console.log('[ct4perf] recording ' + PERF.cap + ' frames…');
  return true;
}
function perfReport() {
  const r = {
    build: BUILD, frames: PERF.dt.length, refresh_hz: PERF.refresh,
    maxFPS: engine ? (engine.maxFPS === undefined ? null : engine.maxFPS) : null, capFps: PERF.capFps || 0,
    aa: AA_ON, dpr: window.devicePixelRatio || 1,
    scaling: engine ? engine.getHardwareScalingLevel() : null, renderScale, scaleFloorHit: TUNE.floorHit,
    render: engine ? [engine.getRenderWidth(), engine.getRenderHeight()] : null,
    dt_ms: { p50: +perfPct(PERF.dt, 0.5).toFixed(1), p95: +perfPct(PERF.dt, 0.95).toFixed(1), p99: +perfPct(PERF.dt, 0.99).toFixed(1), max: +Math.max(0, ...PERF.dt).toFixed(1) },
    cpu_ms: { p50: +perfPct(PERF.cpu, 0.5).toFixed(1), p95: +perfPct(PERF.cpu, 0.95).toFixed(1), p99: +perfPct(PERF.cpu, 0.99).toFixed(1) },
    draws: { p50: perfPct(PERF.draws, 0.5), p95: perfPct(PERF.draws, 0.95), max: Math.max(0, ...PERF.draws) }
  };
  try { console.log('[ct4perf] ' + JSON.stringify(r)); } catch (e) {}
  return r;
}
function perfSample(dtMs, cpuMs) {
  if (!PERF.on) return;
  PERF.dt.push(dtMs); PERF.cpu.push(cpuMs); PERF.draws.push(perf.draws);
  if (PERF.dt.length >= PERF.cap) { PERF.on = false; perfReport(); }
}
/* b341: الكاب كان مكتوب `engine.maxFps` — والاسم الصح في Babylon هو `maxFPS`.
   `maxFps` كان بيتحط كخاصية جديدة على الأوبجكت ومحدش بيقراها، يعني **الكاب كان مش شغال
   خالص**: على شاشة ١٢٠Hz اللعبة كانت بترندر ١٢٠ إطار/ث = ضعف الشغل والحرارة.
   وكمان `maxFPS = 0` بيوقف الرندر تمامًا (بيحط _minFrameTime = MAX_VALUE)، فإلغاء الكاب
   لازم يكون `undefined` — الـgetter بيعتبر undefined = «من غير كاب». */
function setFpsCap(n) {
  if (!engine) return;
  const v = (typeof n === 'number' && isFinite(n) && n > 0) ? Math.round(n) : undefined;
  try { engine.maxFPS = v; } catch (e) {}
  PERF.capFps = v === undefined ? 0 : v;
}
function applyFpsCap() {
  if (!engine) return;
  const raw = QP.get('ct4cap');
  if (raw !== null) { const n = Math.round(Number(raw)); setFpsCap(isFinite(n) && n > 0 ? n : undefined); return; }
  // نسبة ٢:١ بين الشاشة والكاب = إيقاع منتظم: ٩٠→٤٥ و١٢٠→٦٠. تحت ٨٥Hz مفيش كاب.
  // كاب ٩٠→٦٠ (نسبة ١.٥:١) بيدّي إيقاع غير منتظم — ممنوع.
  setFpsCap(PERF.refresh >= 85 ? Math.round(PERF.refresh / 2) : undefined);
}
function perfRefreshTick(dtMs) {
  if (PERF.refresh || PERF._tries >= 12) return;
  PERF._r.push(dtMs);
  if (PERF._r.length >= 60) {
    const med = perfPct(PERF._r, 0.5);
    PERF._r.length = 0;
    PERF._tries = (PERF._tries || 0) + 1;
    // فريمات التحميل الثقيلة مش مقياس لمعدل الشاشة — بنعيد المحاولة (بحد أقصى ١٢)
    if (med > 30) return;
    PERF.refresh = med > 0 ? Math.round(1000 / med) : 0;
    applyFpsCap();
  }
}
try {
  window.__ct4perf = { start: perfStart, report: perfReport, state: () => ({ ...PERF, on: PERF.on }), camfx: () => ({ ...camFxState, on: CAMFX_ON, calm: CAMFX_CALM }) };
  if (QP.get('ct4log') === '1') setTimeout(() => { try { perfStart(); } catch (e) {} }, 15000);
} catch (e) {}

// b304: زاوية الرؤية حسب اتجاه الشاشة — رأسي واسع (1.22) وأفقي أضيق (0.9)
function fovForViewport(eng) {
  try {
    const w = eng.getRenderWidth(), h = eng.getRenderHeight();
    if (FEEL && h > w) return 0.70;   // b429: ٤٠° **أفقي** (fovMode=1) بدل ~٣٦° — توسيع على الجنبين
    return h > w ? 1.22 : 0.9;
  } catch (e) { return 0.9; }
}

/* ---------- b304: دقة الرندر ----------
   كان على الموبايل `max(q.scaling, DPR)` = ٢ على تليفون DPR=2، وBabylon بيقسم على الـscaling،
   فالكادر كان بيترندر بنص دقة CSS (195×422 على شاشة 390×844) — ده اللي بيهزّ/يطمّس كل حاجة.
   دلوقتي بنحسب `renderScale` (نسبة الرندر لكثافة CSS): ١.٠ = دقة CSS كاملة، والأرضية ٠.٧٥.
   بتتقاس مرة عند اللعب بالـlogger وتتخزن، والجلسة الجاية تبدأ منها. `?ct4scale=N` تثبّتها. */
const SCALE_KEY = 'ct4.scale.v1';
let renderScale = 1;
const TUNE = { frames: [], steps: 0, done: false, floorHit: false };
function applyRenderScale(eng, r) {
  renderScale = Math.max(0.75, Math.min(1.5, r));
  try { eng.setHardwareScalingLevel(Math.max(0.4, 1 / renderScale)); } catch (e) {}
  return renderScale;
}
function initialRenderScale() {
  const forced = QP.get('ct4scale');
  if (forced !== null) { const n = parseFloat(forced); if (isFinite(n) && n > 0) return Math.max(0.75, Math.min(1.5, n)); }
  try { const s = parseFloat(localStorage.getItem(SCALE_KEY)); if (isFinite(s) && s > 0) return Math.max(0.6, Math.min(1.5, s)); } catch (e) {}
  return 1.0;
}
function saveRenderScale() { try { localStorage.setItem(SCALE_KEY, String(Math.round(renderScale * 1000) / 1000)); } catch (e) {} }
/* b622 (المالك): دقة تكيفية بدل رقم ثابت — بتبدأ من ١.٠ (دقة كاملة) وتتحرك في خطوات
   ٠.٢٥ لحد ٢.٠ عشان تحافظ على ٥٠–٦٠ fps، بهيستيريسيس: لازم نافذتين (٢ ث لكل واحدة)
   ورا بعض في نفس الاتجاه قبل أي تغيير، فمفيش oscillation. من غير أي UI. */
/* b697 (المالك): أرضية دقة ٠٫٧٥ — tuneAdaptive كان بينزل لـ2.0 (نص الدقة) فاللعبة بتبقى ضبابة.
   1.3333 = دقة ٠٫٧٥ بالظبط (Babylon بيقسم على الـscaling). */
const ADAPT_MAX = 1.3333, ADAPT_MIN_RES = 0.75;
const ADAPT = { level: 1.0, acc: 0, frames: 0, dir: 0, streak: 0, floorHit: false };
function tuneAdaptive(dtMs) {
  if (typeof AUTOT !== 'undefined' && AUTOT.ownsScale) return;   // b992: الدقة ملك الـtier
  if (!engine || !q || q.key !== 'mobile') return;
  if (QP.get('ct4scale') !== null) return;
  try { if (elShown('lobby')) return; } catch (e) { return; }
  ADAPT.acc += dtMs; ADAPT.frames++;
  if (ADAPT.acc < 2000) return;
  const fps = ADAPT.frames * 1000 / ADAPT.acc;
  ADAPT.acc = 0; ADAPT.frames = 0;
  const need = fps < 50 ? 1 : (fps > 58 ? -1 : 0);
  if (!need) { ADAPT.dir = 0; ADAPT.streak = 0; return; }
  if (ADAPT.dir !== need) { ADAPT.dir = need; ADAPT.streak = 0; }
  if (++ADAPT.streak < 2) return;
  ADAPT.streak = 0;
  const next = Math.max(1.0, Math.min(ADAPT_MAX, ADAPT.level + need * 0.25));
  if (need > 0 && next >= ADAPT_MAX - 1e-6) ADAPT.floorHit = true;   // وصل الأرضية ووقف
  if (next !== ADAPT.level) {
    ADAPT.level = next;
    try { engine.setHardwareScalingLevel(next); } catch (e) {}
    try { console.log('[ct4perf] adaptive scaling=' + next + ' fps=' + fps.toFixed(1)); } catch (e) {}
  }
}
function tuneRenderScale(dtMs) {
  if (typeof AUTOT !== 'undefined' && AUTOT.ownsScale) return;   // b992: الدقة ملك الـtier
  if (q && q.key === 'mobile') return;   // b622: الموبايل بقى عند tuneAdaptive
  if (TUNE.done || QP.get('ct4scale') !== null) return;
  if (!engine || !q || q.key !== 'mobile') return;
  try { if (elShown('lobby')) return; } catch (e) { return; }
  TUNE.frames.push(dtMs);
  if (TUNE.frames.length < 45) return;
  const p95 = perfPct(TUNE.frames, 0.95);
  TUNE.frames.length = 0;
  TUNE.steps++;
  /* b341: الحد ٢٢ms كان ثابت، وكاب ٤٥ (فريم كل ٢٢.٢ms) بيعدّيه على طول — فالمقياس كان
     بينزل بالدقة للأرضية من غير أي سبب حقيقي. الحد دلوقتي بياخد الكاب في حسابه. */
  const capFps = (engine && engine.maxFPS) ? engine.maxFPS : 0;
  const targetMs = capFps > 0 ? 1000 / capFps : 16.7;
  const hiMs = Math.max(22, targetMs * 1.25);
  let next = renderScale;
  if (p95 > hiMs && renderScale > 0.75) next = Math.max(0.75, renderScale - 0.125);
  else if (p95 < 13 && renderScale < 1.5) next = Math.min(1.5, renderScale + 0.125);
  if (next !== renderScale) { applyRenderScale(engine, next); saveRenderScale(); }
  if (next <= 0.75 && p95 > hiMs) TUNE.floorHit = true;
  const settled = p95 <= hiMs && p95 >= 13;
  if (settled || TUNE.steps >= 4 || (next === 0.75 && p95 > hiMs)) {
    TUNE.done = true;
    try { console.log('[ct4perf] renderScale=' + renderScale + ' p95=' + p95.toFixed(1) + 'ms' + (TUNE.floorHit ? ' (FLOOR 0.75 reached)' : '')); } catch (e) {}
  }
}

function renderFrame() {
  if (qaSkipRender) return;
  perf.draws = perf.triangles = perf.sdraws = perf.striangles = 0;
  try { PERFQ.renderStart(); } catch (e) {}
  scene.render();
  try { PERFQ.renderEnd(); } catch (e) {}
  perf.max = Math.max(perf.draws, perf.max);
}
let _bootMarked = false;
/* b1239 (الإدارة): حماية تلقائية — لو الموبايل ضعيف، مواد العربية ترجع Standard لوحدها.
   بنقيس زمن الفريم الحقيقى من `engine.getDeltaTime()` على أول ١٠ ثوانى لعب. */
let pbrGuardOff = false;
/* b438 (أداء — مقاس مش تخمين): الـ٦١ مادة PBR اللي جاية من موديلات الـGLB مع
   environmentTexture (IBL) كانت بتاكل ~٤٥٪ من الفريم. A/B في نفس الجلسة: ١.٩٨ إطار/ث
   بالأساس → ٢.٥٣ بإطفاء الـIBL → ٣.٦٣ بشيل الـPBR خالص (×١.٨٣). بنحوّل الـPBR
   لـStandardMaterial بنفس التكستشر والألوان، والإضاءة (Directional + Hemispheric)
   زي ما هي — شيدر أرخص بكتير على موبايل، ومفيش فرق في اللعب. */
function simplifyMaterials() {
  let n = 0;
  try {
    for (const m of scene.materials.slice()) {
      if (!m || !m.getClassName || m.getClassName() !== 'PBRMaterial') continue;
      /* b949: مواد العربيات الموسومة keepPBR بتفضل PBR (بماب الـnormal/roughness) */
      /* b1114 (الإدارة/مينا): **معدن من غير IBL = أسود (0,0,0) بالظبط.** على الموبايل
         الـenvironmentTexture بيتلغى (b438) عشان الأداء، والمواد الموسومة keepPBR كانت
         بتفضل PBR — فالعربيات كلها كانت بترندر سودة على الموبايل: المعدن مالوش diffuse،
         كل انعكاسه من الـIBL، فمن غير IBL مفيش لون. القاعدة: مفيش IBL ⇒ مفيش keepPBR. */
      if (m.metadata && m.metadata.keepPBR && scene.environmentTexture) continue;
      /* b1238: مواد جسم التاكسى (GLB) اسمها بيبدأ بـ`taxi-` أو `trGLB_taxi` وملفوفة
         من غير keepPBR لو البيئة ما كانتش جاهزة وقت التحميل. بنستثنيها بالاسم —
         العربية بس — عشان منظرها يفضل PBR على الموبايل. */
      if (!pbrGuardOff && scene.environmentTexture && /^(taxi[-_]|trGLB_taxi)/i.test(m.name || '')) continue;
      try {
        const sm = new StandardMaterial(m.name + ':std', scene);
        if (m.albedoTexture) { sm.diffuseTexture = m.albedoTexture; if (m.albedoTexture.hasAlpha) sm.useAlphaFromDiffuseTexture = true; }
        else if (m.albedoColor) sm.diffuseColor = m.albedoColor.clone();
        if (m.emissiveTexture) sm.emissiveTexture = m.emissiveTexture;
        else if (m.emissiveColor) sm.emissiveColor = m.emissiveColor.clone();
        /* b1214 (فريق المركبات): **الزجاج كان لوح أسود من غير انعكاس** — على الموبايل
           الـIBL بيتلغى (b438) وكل مادة بتتحوّل Standard بـspecular ٠٫٠٧ وقوة ٢٤، يعني
           لمعة ميتة. جسم العربية بقى ليه لمعان حقيقى (specular ٠٫٥٠ وقوة ١٢٨) عشان
           الزجاج يعكس السما والدهان ياخد تدرّج ناعم بدل حواف حادة بين الوجوه. */
        const _carBody = /ptaxi_mat|trGLB_|trCar|taxiPaint|taxiGlass|carBody/i.test(m.name || '');
        if (_carBody) { sm.specularColor = new Color3(0.5, 0.52, 0.56); sm.specularPower = 128; }
        else { sm.specularColor = new Color3(0.07, 0.07, 0.08); sm.specularPower = 24; }
        sm.backFaceCulling = m.backFaceCulling !== false;
        if (typeof m.alpha === 'number' && m.alpha < 1) sm.alpha = m.alpha;
        try { if (m.needAlphaBlending && m.needAlphaBlending()) sm.alphaMode = 1; } catch (e) {}
        for (const mesh of scene.meshes) if (mesh && mesh.material === m) mesh.material = sm;
        /* b1071 (الإدارة): التجميد بيمنع إعادة كومبايل الشيدر لما الـcasters تتضاف
           بعد كده (٢٫٥–١٨ ثانية) — فالظل بيتحسب ومبيتقراش فى الشيدر أبدًا.
           مع الظل شغال: مفيش تجميد. */
        if (!SHADOWS_ON) { try { sm.freeze(); } catch (e) {} }   // b438: مواد ثابتة — تتجمّد بعد التحميل
        /* القديمة بتتشال لو مفيش ميش بيستخدمها — عشان عدّاد المواد يفضل حقيقي */
        try { if (!scene.meshes.some((mm) => mm && mm.material === m)) m.dispose(); } catch (e) {}
        n++;
      } catch (e) {}
    }
  } catch (e) {}
  return n;
}

/* b949/b952 (الإدارة — شكوى المالك «العربيات كرتونية»): على الموبايل كان بيتم إطفاء
   الـIBL وتحويل كل مواد الـGLB لـStandard (b438، قرار أداء)، فالعربيات بقت مطفية بلا
   انعكاسات ولا خرائط normal/roughness — ده كان السبب الحقيقي للشكل الكرتوني، مش الموديل.
   b952: الانعكاسات بقت **افتراضية** للتاكسي + أقرب عربيتين مرور بس (٣ مواد)، مش للمشهد
   كله — الانعكاس بيتحط على المادة نفسها مش IBL عام. للإطفاء: ?pbrcars=0 · للكل: ?pbrcars=all */
/* b1059 (الإدارة): الظل الاتجاهى بقى **مفتوح افتراضيًا** — كان خلف ?shadows=1 فماكانش
   بيوصل للاعب خالص، وده أكبر فرق بين «لعبة» و«لعبة مسطحة». ?shadows=0 بيرجّعه مقفول،
   والتبديل التلقائى بيطفيه عند أول مستوى أداء أقل من الأعلى. */
/* b1096 (الإدارة): ?noshadow=1 بيقفل الظل من أصله (مش بيعمل generator خالص) —
   عشان A/B نضيف: نفس المشهد بالظبط، والفرق هو تكلفة الظل الحقيقية. */
const SHADOWS_ON = (() => {
  try {
    const q = new URLSearchParams(location.search);
    if (q.get('noshadow') === '1') return false;
    return q.get('shadows') !== '0';
  } catch (e) { return true; }
})();
const CAR_PBR_MODE = (() => {
  try {
    const v = new URLSearchParams(location.search).get('pbrcars');
    if (v === '0') return 'off';
    if (v === 'all') return 'all';
    return 'near';
  } catch (e) { return 'near'; }
})();
function carEnvPass() {
  if (CAR_PBR_MODE === 'off' || !envTex) return 0;
  let n = 0;
  const seen = new Set();
  const apply = (m) => {
    if (!m || seen.has(m)) return;
    seen.add(m);
    try {
      if (m.getClassName && m.getClassName() !== 'PBRMaterial') return;
      m.reflectionTexture = envTex;
      m.environmentIntensity = 1.0;
      n++;
    } catch (e) {}
  };
  const applyMesh = (mesh) => {
    if (!mesh) return;
    const mm = mesh.material;
    if (Array.isArray(mm)) for (const x of mm) apply(x); else apply(mm);
  };
  try {
    /* تاكسي اللاعب + أقرب عربيتين مرور — بندور عليهم من الميشات مش من قائمة المواد،
       لأن مادة التاكسي مش دايمًا بتبان في scene.materials في نفس اللحظة (b955: كان
       ده سبب إن ?pbrcars=all كان بيسيب التاكسي من غير انعكاس — أضعف من الافتراضي). */
    const taxiMesh = scene.meshes.find((m) => m && /taxiGLB/.test(m.name || ''));
    applyMesh(taxiMesh);
    let px = null;
    try { px = taxiMesh ? taxiMesh.getAbsolutePosition() : null; } catch (e) {}
    const cars = (traffic && traffic.cars) ? traffic.cars.filter((c) => c && c.node && (!c.node.isEnabled || c.node.isEnabled())) : [];
    if (cars.length) {
      const list = cars.map((c) => {
        let d = 0;
        try {
          const p = c.node.getAbsolutePosition ? c.node.getAbsolutePosition() : c.node.position;
          d = px ? Vector3.DistanceSquared(p, px) : 0;
        } catch (e) {}
        return { c, d };
      }).sort((a, b) => a.d - b.d).slice(0, 2);
      for (const { c } of list) {
        try {
          const kids = c.node.getChildMeshes ? c.node.getChildMeshes(false) : [];
          for (const k of kids) applyMesh(k);
          if (!kids.length) applyMesh(c.node);
        } catch (e) {}
      }
    }
    if (CAR_PBR_MODE === 'all') {
      for (const m of scene.materials) if (m && m.metadata && m.metadata.keepPBR) apply(m);
    }
  } catch (e) {}
  return n;
}

/* b436 (المالك): صندوق خطأ ظاهر على الشاشة — أي استثناء أو promise مرفوض بعد التحميل
   بيبان بار أحمر صغير ثابت (أول ١٢٠ حرف + أول سطر من الستاك) فوق خلفية معتمة.
   لو الشاشة وقفت على تليفون اللاعب، سكرين شوت واحد بيبقى فيه السبب بدل التخمين.
   مفيش خطأ = مفيش بار. */
function installErrorBar() {
  let bar = null;
  const show = (kind, msg, stack) => {
    try {
      /* b525 (المالك): مفيش خطأ خام في وش اللاعب. التفاصيل (النوع + الرسالة + الستاك)
         بتروح للكونسول. لو المطوّر عايز النص الخام على الشاشة، ?dbg=1 بترجّعه زي الأول.
         b1055 (الإدارة): فى الوضع العادى الشريط مش بيترسم خالص — كان بيعرض نفس جملة
         التوست بالحرف، فاللاعب كان بيشوف «حصل خطأ بسيط» مرتين فى نفس اللحظة.
         السطح الوحيد بقى التوست فى fail(). */
      const raw = kind + ': ' + String(msg == null ? '' : msg).slice(0, 120) + '\n' +
        String(stack || '').split('\n')[0].slice(0, 120);
      try { console.error('[ct4]', raw); } catch (e) {}
      let dbgRaw = false;
      try { dbgRaw = new URLSearchParams(location.search).get('dbg') === '1'; } catch (e) {}
      if (!dbgRaw) return;
      if (!bar) {
        bar = document.createElement('div');
        bar.id = 'errBar';
        bar.style.cssText = 'position:fixed;left:6px;right:6px;top:calc(6px + env(safe-area-inset-top));z-index:99999;' +
          'pointer-events:none;font:700 10px ui-monospace,monospace;color:#ffdede;background:rgba(110,10,10,.94);' +
          'border:1px solid #ff6a6a;border-radius:8px;padding:6px 8px;white-space:pre-wrap;direction:ltr;text-align:left;line-height:1.35';
        document.body.appendChild(bar);
      }
      bar.textContent = bar.textContent ? (bar.textContent + '\n---\n' + raw).slice(-900) : raw;
    } catch (e) {}
  };
  try {
    addEventListener('error', (e) => {
      const err = e && e.error;
      show('ERR', (e && e.message) || (err && err.message), (err && err.stack) || ((e && e.filename) || '') + ':' + ((e && e.lineno) || ''));
    });
    addEventListener('unhandledrejection', (e) => {
      const r = e && e.reason;
      show('REJ', (r && r.message) || r, (r && r.stack) || '');
    });
  } catch (e) {}
}

/* b436 (المالك): عدّاد fps ظاهر دايمًا — رقم واحد ١٠px في الركن. أي بلاغ عن بطء أو
   «العربية مش بتتحرك» يبقى معاه رقم من تليفون اللاعب، مش تخمين من عندنا.
   b439: بقى شيب تشخيص كامل: fps · tier · canvas · dpr · scale · draw · tri. */
let fpsChip = null, fpsAcc = 0, fpsFrames = 0, fpsLast = 0;
/* عدّاد النداءات الحقيقي — بنعوّق سياق الـWebGL مرة واحدة ونعدّ على الفريم */
let glDraw = 0, glTri = 0, glPatched = false, glFrames = 0;
function patchGLCounters() {
  if (glPatched) return; glPatched = true;
  try {
    const P = window.WebGL2RenderingContext && window.WebGL2RenderingContext.prototype;
    if (!P) return;
    const de = P.drawElements, da = P.drawArrays, dei = P.drawElementsInstanced, dai = P.drawArraysInstanced;
    if (de) P.drawElements = function (m, c) { glDraw++; glTri += (c / 3) | 0; return de.apply(this, arguments); };
    if (da) P.drawArrays = function (m, f, c) { glDraw++; glTri += (c / 3) | 0; return da.apply(this, arguments); };
    if (dei) P.drawElementsInstanced = function (m, c, t, o, n2) { glDraw++; glTri += (((c / 3) | 0) * n2); return dei.apply(this, arguments); };
    if (dai) P.drawArraysInstanced = function (m, f, c, n2) { glDraw++; glTri += (((c / 3) | 0) * n2); return dai.apply(this, arguments); };
  } catch (e) {}
}
/* b439 (المالك): سلّم جودة تلقائي — Redmi بـ٢ إطار وموبايل تاني بـ٦٠ محتاجين إعدادين
   مختلفين. بينزل درجة لوحده لو الـfps < ٢٥ لمدة ثانيتين، ومش بيرجع لفوق في نفس
   الجلسة (منع التذبذب). الدرجة بتغيّر دقة الرندر وعدد المشاة. */
const TRAFFIC_ON = (() => { try { return new URLSearchParams(location.search).get('traffic') !== '0'; } catch (e) { return true; } })();
const PHYSICS_ON = (() => { try { return new URLSearchParams(location.search).get('physics') !== '0'; } catch (e) { return true; } })();
const QTIERS = [
  { scale: 0.75, peds: 100, far: 0 },
  { scale: 0.65, peds: 80, far: 0 },
  { scale: 0.55, peds: 60, far: 0 },
  { scale: 0.50, peds: 50, far: 0 },
  /* b467 (t4 «safe»): شبكة الأمان لأي جهاز مهما كان — مش بنعرف نوع الـGPU،
     فبنقيس وننزل. مشهد ١٨٠م + ٦ مشاة + سكيل ٠٫٤ + بدون ظلال/انعكاسات. */
  { scale: 0.40, peds: 40, far: 180 }
];
let qTier = 0, qBadMs = 0, qGoodMs = 0, qDrops = 0;
/* b935 (الإدارة): تحكّم تلقائي في الجودة بالقياس — مش بس سكيل ومشاة زي السلّم القديم.
   ٠ = كامل · ١ = بدون ظلال · ٢ = نص كثافة المرور + مدى أقصر · ٣ = موديل مفصّل واحد.
   نزول بعد ثانيتين تحت ٣٠ فريم، وطلوع بعد ١٠ ثواني فوق ٥٠. */
let perfLevel = 0, perfBadMs = 0, perfGoodMs = 0;
let revHintArmed = false;   // b956: تلميح الرجوع ميتقالش قبل ما اللاعب يسوق
let topCam = null;          // b959: كاميرا جرد من فوق (QA)
function applyPerfLevel(n) {
  perfLevel = Math.max(0, Math.min(3, n | 0));
  /* ١ — الظلال: أغلى تمريرة (المشهد بيترسم مرتين) وأقل حاجة بتفرق في لعبة سريعة */
  try {
    /* b1066 (الإدارة): نظام الجودة الأوتوماتيك كان بيقفل الظل ويتمسح الـgenerator
       بعد ~٩٠ ثانية لعب (qTier بينزل ٢). الظل هو الفرق البصرى الأساسى — فبقى
       **برّه نظام الـtier خالص**: مبيتشالش أبدًا. التخفيض لو لزم بيبقى فى
       جودة الفلترة وتحديث الخريطة، مش فى وجود الظل نفسه. */
    scene.shadowsEnabled = true;
    try {
      if (shadowGen) {
        const heavy = perfLevel >= 2;
        shadowGen.filteringQuality = heavy ? 0 : 1;
        const sm = shadowGen.getShadowMap ? shadowGen.getShadowMap() : null;
        if (sm) sm.refreshRate = 1;   // b1074: مفيش تعطيل لتحديث الخريطة — كانت ٢ على المستويات التقيلة
      }
    } catch (e) {}
  } catch (e) {}
  /* ٢ — نص كثافة المرور + مدى رسم أقصر */
  try { window.__ct4TrafficHalf = perfLevel >= 2; } catch (e) {}
  /* b1157: الهوك ده كان فى باتش city2 (hunk اتخطّى لأن الكونتكست كان متغيّر) —
     رجع باليد. عدّاد المرور بدل ما تدور على الباص بالعين. */
  try {
    window.__ct4Traffic = () => {
      try {
        if (!traffic) return null;
        const live = (traffic.cars || []).filter((c) => c && c.node && (!c.node.isEnabled || c.node.isEnabled()));
        const byModel = {};
        for (const c of live) byModel[c.model] = (byModel[c.model] || 0) + 1;
        const busAt = live.filter((c) => c.model === 'bus')
          .map((c) => ({ x: Math.round(c.node.position.x), z: Math.round(c.node.position.z), kmh: +Math.abs((c.speed || 0) * 3.6).toFixed(0) }))
          .slice(0, 6);
        return { total: live.length, byModel, buses: byModel.bus || 0, busAt, parked: traffic.parkedCount || 0 };
      } catch (e) { return null; }
    };
  } catch (e) {}
  /* b1161: عدّاد الكولايدرات بالاسم — لكام عمود نور على رصيف أضيق من العربية. */
  try {
    window.__ct4ColliderStats = () => {
      const out = {};
      try { world.forEachCollider((c) => { const n = colliderNames.get(c.handle) || 'unlabelled'; out[n] = (out[n] || 0) + 1; }); } catch (e) {}
      return out;
    };
  } catch (e) {}
  /* b1187 (QA): قوائم الكيرب والبلوكات كاملة — لحساب الفوهات المسدودة. */
  try {
    window.__ct4KerbsRaw = () => {
      const kerbs = [], blocks = [];
      try {
        world.forEachCollider((c) => {
          const nm = colliderNames.get(c.handle) || '';
          const sh = c.shape; if (!sh || !sh.halfExtents) return;
          const he = sh.halfExtents, t = c.translation();
          if (nm === 'kerb') kerbs.push({ x: +t.x.toFixed(2), z: +t.z.toFixed(2), hx: +he.x.toFixed(2), hz: +he.z.toFixed(2) });
          else if (nm === 'city block') blocks.push({ x: +t.x.toFixed(2), z: +t.z.toFixed(2), hx: +he.x.toFixed(2), hz: +he.z.toFixed(2) });
        });
      } catch (e) {}
      return { kerbs, blocks };
    };
  } catch (e) {}
  /* b1162: كام كيرب على رصيف أضيق من طول العربية (٤٫١٦م)؟ */
  try {
    window.__ct4NarrowKerbs = (carLen) => {
      const L = carLen || 4.16;
      const kerbs = [], blocks = [];
      try {
        world.forEachCollider((c) => {
          const nm = colliderNames.get(c.handle) || '';
          const sh = c.shape; if (!sh || !sh.halfExtents) return;
          const he = sh.halfExtents, t = c.translation();
          if (nm === 'kerb') kerbs.push({ x: t.x, z: t.z, hx: he.x, hz: he.z });
          else if (nm === 'city block') blocks.push({ x: t.x, z: t.z, hx: he.x, hz: he.z });
        });
      } catch (e) {}
      let narrow = 0, worst = null; const samples = [];
      for (const k of kerbs) {
        const longZ = k.hz > k.hx;
        let best = 1e9;
        for (const b of blocks) {
          if (longZ) {
            if (k.z < b.z - b.hz || k.z > b.z + b.hz) continue;
            best = Math.min(best, Math.abs(Math.abs(k.x - b.x) - b.hx));
          } else {
            if (k.x < b.x - b.hx || k.x > b.x + b.hx) continue;
            best = Math.min(best, Math.abs(Math.abs(k.z - b.z) - b.hz));
          }
        }
        if (best < L) {
          narrow++;
          if (!worst || best < worst.d) worst = { d: +best.toFixed(2), x: +k.x.toFixed(1), z: +k.z.toFixed(1) };
          if (samples.length < 12 && (narrow % 37) === 1) samples.push({ d: +best.toFixed(2), x: +k.x.toFixed(1), z: +k.z.toFixed(1), longZ });
        }
      }
      return { kerbs: kerbs.length, blocks: blocks.length, narrow, worst, samples };
    };
  } catch (e) {}
  try {
    if (scene && scene.activeCamera) {
      const base = q && q.drawDist ? q.drawDist * 3.2 : 250;
      scene.activeCamera.maxZ = perfLevel >= 2 ? Math.min(base, 190) : base;
    }
  } catch (e) {}
  /* ٣ — موديل مرور مفصّل واحد بس */
  /* b1093: تفاصيل المرور — ٦ على الديسكتوب و٤ على الموبايل، و٢ عند أقصى تخفيض. */
  try { window.__ct4DetailK = perfLevel >= 3 ? 2 : (q && q.key === 'mobile' ? 4 : 6); } catch (e) {}
  try { console.log('[ct4perf] level=' + perfLevel + ' fps=' + (fpsLast || 0).toFixed(1)); } catch (e) {}
  return perfLevel;
}
/* b938: يُندَه كل نص ثانية من القياس — ٣٠ فريم لمدة ثانيتين ينزّل درجة، ٥٠ فريم ١٠ ثواني يطلّعها */
function autoQualityTick(fps) {
  try {
    if (!(fps > 0) || performance.now() < 5000) return;
    if (fps < 30) {
      perfBadMs += 500; perfGoodMs = 0;
      if (perfBadMs >= 2000 && perfLevel < 3) { applyPerfLevel(perfLevel + 1); perfBadMs = 0; }
    } else if (fps > 38) {
      /* b954: كان ٥٠ — أي جهاز بين ٣٠ و٥٠ فريم كان بيفضل نازل درجة للأبد (منطقة ميتة)،
         فلو الظل اتقفل مرة مش بيرجع. العتبة بقت ٣٨ عشان الفتح يبقى ممكن على نفس الجهاز. */
      perfGoodMs += 500; perfBadMs = 0;
      if (perfGoodMs >= 10000 && perfLevel > 0) { applyPerfLevel(perfLevel - 1); perfGoodMs = 0; }
    } else { perfBadMs = 0; perfGoodMs = 0; }
  } catch (e) {}
}
function setTier(n) {
  n = Math.max(0, Math.min(QTIERS.length - 1, n | 0));
  qTier = n;
  const T = QTIERS[n];
  try { renderScale = T.scale; engine.setHardwareScalingLevel(Math.max(0.25, 1 / T.scale)); } catch (e) {}
  try { if (typeof peds !== 'undefined' && peds && peds.setActorCount) peds.setActorCount(T.peds); } catch (e) {}
  /* t4: مشهد أقصر — maxZ الافتراضي من الـpreset، والـt4 بيقصّه لـ١٨٠م */
  try {
    if (scene && scene.activeCamera) {
      const base = q && q.key === 'mobile' ? 250 : (q && q.drawDist ? q.drawDist * 3.2 : 250);
      scene.activeCamera.maxZ = T.far ? Math.min(base, T.far) : base;
    }
  } catch (e) {}
  qBadMs = 0; qGoodMs = 0;
  return { tier: qTier, scale: T.scale, peds: T.peds };
}
/* b785 (الإدارة): تدريج تلقائي بالقياس بدل سؤال المالك عن موبايله.
   بنسيب ٣٠ فريم تسخين (تحميل/كومبايل)، وبعدهم ٩٠ فريم لعب حقيقية بتتقاس،
   المتوسط بيختار درجة الجودة، والدرجة بتتخزن في localStorage فالجهاز بيفتح على
   مستواه بعد كده من غير ما يقيس تاني. ?autotier=0 بيقفلها، و?autotier=reset بيمسح المحفوظ. */
const AUTOT_KEY = 'ct4.autoTier.v1';
const AUTOT = { frames: 0, acc: 0, warm: 0, done: false, picked: null, fps: 0, saved: false, off: false, times: [], level: null };
/* b795 (الإدارة): التدريج التلقائي ليه سلّمه الخاص — مش سلّم الطوارئ (QTIERS) اللي
   بينزل لـ٦ مشاة. أول تجربة على b794 نزّلت الشارع من ٢٠٠ مشّاي لـ٦ (٣ ظاهرين)،
   والمدينة بقت فاضية. السلّم ده بيحافظ على الشارع: ٢٠٠ / ١٤٠ / ٨٠ كحد أدنى. */
/* b991 (الإدارة): السلّم كان مكسور — تلات مستويات من أربعة على ٣٠٠–٣٤٠ مشّاء، والرابع
   بينزل ٧٣٪ مرة واحدة لـ٨٠. يعني درجتين مش سلّم: الشارع بيفضى فجأة عند النزول، وبيزحم
   فجأة عند الطلوع. السلّم بقى ٣٤٠ · ٣٠٠ · ٢٢٠ · ١٤٠ — كل خطوة ٢٥–٣٠٪.
   والدقة: ultra hw 0.6 · high 0.75 · medium 1.0 · low 1.5 (نفس أرقام الإدارة للثلاثة). */
const AUTO_LEVELS = [
  { key: 'ultra', label: 'خرافي', peds: 340, scale: 1.6667 },
  { key: 'high', label: 'عالي', peds: 300, scale: 1.3333 },
  { key: 'medium', label: 'متوسط', peds: 220, scale: 1.0 },
  { key: 'light', label: 'خفيف', peds: 140, scale: 0.6667 }
];
/* b991 (الإدارة): ?tier=low|medium|high|ultra بيفرض المستوى ويقفل التبديل التلقائي —
   من غيره مفيش A/B جوه نفس البيلد، وأي مقارنة بصرية بين مستويين مستحيلة.
   ?perf=high (أو أي اسم مستوى) بيشتغل زي ?tier كمان. */
const TIER_FORCE = (() => {
  try {
    const sp = new URLSearchParams(location.search);
    const raw = sp.get('tier') || sp.get('perf');
    const v = String(raw || '').toLowerCase();
    const names = ['ultra', 'high', 'medium', 'light', 'low'];
    const i = names.indexOf(v);
    if (i < 0) return null;
    return i === 4 ? 3 : i;
  } catch (e) { return null; }
})();
function autoTierLabel(n) { return (AUTO_LEVELS[n] || {}).label || '؟'; }
function autoTierPick(fps) {
  if (fps >= 45) return 0;
  if (fps >= 25) return 1;
  return 2;
}
function autoTierApply(n, why) {
  const L = AUTO_LEVELS[n] || AUTO_LEVELS[3];
  /* b992 (الإدارة): دقة الرندر بقت ملك الـtier. كان فيه مُعايِرين تانيين (tuneAdaptive و
     tuneRenderScale) بيكتبوا setHardwareScalingLevel كل شوية، فـ?tier=high كان بيفضل
     hw=1.333 زي low بالظبط — يعني A/B بين المستويات كان مستحيل. */
  AUTOT.ownsScale = true;
  const prev = AUTOT.picked;
  AUTOT.picked = n; AUTOT.done = true; AUTOT.level = L.key;
  /* b984 (الإدارة): قرار التدريج بيتسجّل — «من X لـY عند الثانية N بسبب كذا».
     من غير السطر ده، لو اللعبة بطيئة عند المالك مش بنعرف إذا كان الـtier نزل ولا لأ. */
  try { PERFQ.tierChange(prev === null ? '-' : prev, n, why, AUTOT.fps); } catch (e) {}
  try { setTier(Math.min(2, Math.max(0, n))); } catch (e) { try { qTier = Math.min(2, Math.max(0, n)); } catch (e2) {} }   // b991: سلّم الدقة (QTIERS) فضل ٣ درجات، سلّم المشاة بقى ٤
  try { renderScale = L.scale; engine.setHardwareScalingLevel(Math.max(0.25, 1 / L.scale)); } catch (e) {}
  /* b997: كارت مدمج = أرضية دقة ١٫٢٥ (٠٫٨ سكيل) مهما كان المستوى — البكسل هو التكلفة. */
  try { if (isIntegratedGpu()) engine.setHardwareScalingLevel(Math.max(1.25, 1 / L.scale)); } catch (e) {}
  try { if (peds && peds.setActorCount) peds.setActorCount(L.peds); } catch (e) {}
  /* b984: الـpost-processing بيتقفل على MEDIUM وLOW — كل pass بياخد تكلفة على كل بكسل. */
  try {
    if (pipeline) { const off = n >= 1; pipeline.bloomEnabled = off ? false : !!(q && q.bloom); pipeline.fxaaEnabled = off ? false : !!(q && q.fxaa); }
  } catch (e) {}
  /* b984: صفر سبوت لايت على LOW — الفوانيس emissive بس (كل ضوء حقيقي = تركيبة شيدر جديدة). */
  try { if (n >= 3 && scene) for (const l of scene.lights) { try { if (l.getClassName && l.getClassName() === 'SpotLight') l.setEnabled(false); } catch (e2) {} } } catch (e) {}
  /* b984: مدى الرؤية — LOW بيقصّه ٢٠٠م؛ اللاعب عايز يشوف اللي قدامه مش الخريطة كلها. */
  try {
    if (scene && scene.activeCamera) {
      const base = (q && q.key === 'mobile') ? 260 : 320;
      scene.activeCamera.maxZ = n >= 3 ? Math.min(base, 200) : base;
    }
  } catch (e) {}
  try { localStorage.setItem(AUTOT_KEY, JSON.stringify({ tier: n, fps: +(AUTOT.fps || 0).toFixed(1), v: 1 })); } catch (e) {}
  try { console.log('[ct4perf] autoTier=' + L.key + ' peds=' + L.peds + ' scale=' + L.scale + ' fps=' + (AUTOT.fps || 0).toFixed(1) + ' ' + why); } catch (e) {}
}
/* b997 (الإدارة): على كارت مدمج (Intel UHD / HD Graphics / Radeon Vega المدمج) الأولوية
   تنزيل **دقة الرندر** قبل تنزيل الجودة — البكسلات أرخص من المشاة على كارت ضعيف.
   القياس على جهاز المالك: Intel UHD 630 اختار «متوسط» بـhw=1، وده أعلى دقة على أضعف كارت. */
function isIntegratedGpu() {
  try {
    const gl = String(glRendererFull ? glRendererFull() : '');
    return /intel|uhd graphics|hd graphics|iris|radeon\(tm\) vega|vega \d|mali|adreno|powervr/i.test(gl);
  } catch (e) { return false; }
}
/* b1067 (الإدارة): الفريق كان بيحاول يغيّر المستوى يدوى فبيرجع تانى — مفيش واجهة
   للتغيير اليدوى. الهوك ده بيثبّت المستوى ويحفظه، وبيقفل التدريج التلقائى. */
try {
  window.__ct4SetTier = (n) => {
    try {
      autoTierApply(n, '(manual)');
      AUTOT.off = true; AUTOT.manual = true;
      localStorage.setItem(AUTOT_KEY, JSON.stringify({ tier: n, manual: true, fps: 0 }));
      return { ok: true, tier: n };
    } catch (e) { return { ok: false, err: String(e && e.message) }; }
  };
  window.__ct4Tier = () => ({
    level: AUTOT.picked, key: (AUTO_LEVELS[AUTOT.picked] || {}).key || null,
    qTier, autoTierOff: !!AUTOT.off, manual: !!AUTOT.manual,
    scale: (() => { try { return engine.getHardwareScalingLevel(); } catch (e) { return null; } })()
  });
} catch (e) {}

function autoTierBoot() {
  try {
    if (TIER_FORCE !== null) {
      autoTierApply(TIER_FORCE, '(forced by ?tier/' + TIER_FORCE + ')');
      AUTOT.off = true;
      return;
    }
    if (/[?&]autotier=0/.test(location.search)) { AUTOT.off = true; return; }
    if (/[?&]autotier=reset/.test(location.search)) { localStorage.removeItem(AUTOT_KEY); return; }
    const raw = localStorage.getItem(AUTOT_KEY);
    if (!raw) {
      /* b984 (الإدارة): أول تشغيل بيبدأ من **تحت** مش من فوق — أول ١٠ ثواني هي اللي
         بيحكم فيها المالك، ومش عايزينها تقيلة على جهاز ما نعرفوش. الرفع بالقياس. */
      /* b1067 (الإدارة): اللعبة كانت بتبدأ من «خفيف» من غير ما حد يختار — يعنى أول
         ثانية على أى جهاز جديدة كانت أقل دقة وأقل مشاة. بقت تبدأ من «عالي»؛
         النزول بيحصل بالقياس بعد كده (والظل مش مربوط بالسلّم أصلًا). */
      autoTierApply(1, '(start HIGH — no saved tier)');
      AUTOT.done = false;
      return;
    }
    const v = JSON.parse(raw);
    if (v && typeof v.tier === 'number' && v.tier >= 0 && v.tier < AUTO_LEVELS.length) {
      AUTOT.fps = v.fps || 0; AUTOT.saved = true;
      /* b1069 (الإدارة): لو المستوى محفوظ بإيد حد (manual) يبقى التدريج التلقائى
         مقفول خالص — قبل كده كان بيفضل سامع للـbad frames ويرجّعه «خفيف». */
      if (v.manual) AUTOT.off = true;
      autoTierApply(v.tier, v.manual ? '(saved manual)' : '(saved)');
    }
  } catch (e) {}
}
function autoTierTick(dtMs) {
  if (!(dtMs > 0)) return;
  /* b992: العدد بيتطبّق حتى لو التبديل التلقائي مقفول (?tier= أو ?autotier=0) — قبل كده
     كان بيرجع قبل السطر ده، فكل مستويات ?tier كانت بتفضل على نفس عدد المشاة (١٤٠). */
  try {
    if (AUTOT.picked !== null && !AUTOT.pedsApplied && typeof peds !== 'undefined' && peds && peds.setActorCount) {
      peds.setActorCount((AUTO_LEVELS[AUTOT.picked] || AUTO_LEVELS[3]).peds);
      AUTOT.pedsApplied = true;
    }
  } catch (e) {}
  if (AUTOT.off) return;
  /* b982: المهلة على ساعة الحقيقة مش مجموع dtMs؛ b984: هيستيريسيس — نزول بعد ٣٠ فريم
     وحش وطلوع بعد ٣٠٠ فريم حلو، عشان التدريج ميتنططش بين درجتين. */
  try { if (qaSkipRender || isPaused() || docHidden || elShown('lobby')) { AUTOT.t0 = 0; return; } } catch (e) { return; }

  const nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  if (!AUTOT.t0) AUTOT.t0 = nowMs;
  AUTOT.t = nowMs - AUTOT.t0;
  if (AUTOT.t > 12000 && AUTOT.frames < 90 && AUTOT.picked === 0) { autoTierApply(1, '(timeout fallback — ' + Math.round(AUTOT.t / 1000) + 's, ' + AUTOT.frames + ' frames)'); return; }
  const dt = Math.min(dtMs, 500);
  if (AUTOT.warm < 60) { AUTOT.warm++; return; }
  AUTOT.frames++; AUTOT.acc += dt; AUTOT.times.push(dt);
  if (dt > 33) { AUTOT.bad = (AUTOT.bad || 0) + 1; AUTOT.good = 0; }
  else if (dt <= 20) { AUTOT.good = (AUTOT.good || 0) + 1; AUTOT.bad = 0; }
  const cur = AUTOT.picked === null ? 3 : AUTOT.picked;
  if ((AUTOT.bad || 0) >= 30 && cur < AUTO_LEVELS.length - 1) {
    AUTOT.fps = 1000 / dt;
    autoTierApply(Math.min(AUTO_LEVELS.length - 1, cur + 1), '(30 bad frames @' + Math.round(dt) + 'ms)');
    AUTOT.done = false; AUTOT.bad = 0; AUTOT.good = 0; return;
  }
  if ((AUTOT.good || 0) >= 300 && cur > 0) {
    AUTOT.fps = 1000 / dt;
    autoTierApply(cur - 1, '(300 good frames @' + Math.round(dt) + 'ms)');
    AUTOT.done = false; AUTOT.bad = 0; AUTOT.good = 0; return;
  }
  if (AUTOT.frames % 90 === 0) AUTOT.fps = 1000 / dt;
}
/* نافذة fps لآخر ١٢٠ فريم — الرقم اللي __ct4.perf() بيرجّعه، مش تقدير. */
const FPS_RING = new Float32Array(120);
let fpsRingI = 0, fpsRingN = 0;
function fpsRingAdd(dtMs) {
  if (!(dtMs > 0) || dtMs > 1000) return;
  FPS_RING[fpsRingI] = dtMs; fpsRingI = (fpsRingI + 1) % FPS_RING.length;
  if (fpsRingN < FPS_RING.length) fpsRingN++;
}
function fpsRingAvg() {
  if (!fpsRingN) return 0;
  let sum = 0;
  for (let i = 0; i < fpsRingN; i++) sum += FPS_RING[i];
  return sum > 0 ? fpsRingN * 1000 / sum : 0;
}
/* b984 (الإدارة): مسبار الأداء — التفاصيل في src/perf.js. ?perf=1 يفتح أوفيرلاي،
   و__ct4.perfReport() بيرجّع نفس الأرقام JSON (p50/p95/p99/أقصى فريم + هيستوجرام + مراحل). */
const PERFQ = createPerfProbe({
  scene: () => scene, engine: engine, tier: () => qTier, tierLabel: (n) => autoTierLabel(n), build: () => BUILD,
  autoLevel: () => AUTOT.picked,
  levelLabel: () => (AUTOT.picked === null ? '؟' : (AUTO_LEVELS[AUTOT.picked] || {}).label || '؟'),
  /* b988 (الإدارة): أعلى ٦ أنظمة بالـEMA + الـheap — نفس أرقام __ct4.perfSystems()،
     بس في نفس تقرير الفريم عشان يبقى فيه رقم واحد بيجاوب «مين بياكل الوقت». */
  systems: () => {
    try {
      const o = [];
      for (const k in SYS) o.push([k, +SYS[k].ema.toFixed(1), +SYS[k].max.toFixed(0)]);
      o.sort((a, b) => b[1] - a[1]);
      return o.slice(0, 6);
    } catch (e) { return []; }
  },
  heapMb: () => { try { return performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null; } catch (e) { return null; } }
});
try { if (window.__ct4) window.__ct4.perfReport = () => PERFQ.report(); } catch (e) {}
/* b1225 (الإدارة): على الديسكتوب أزرار اللمس بتاخد نص الشاشة ومش ليها لازمة — الكيبورد
   شغال. بنخفيها ونحط تلميح بالأسهم. التصنيف من SDK المنصة الأول (زى ما الدوكيومنت بيقول)
   وبعدها من مقاس الشاشة، مش من اللمس. */
try {
  const info = (window.CG && window.CG.systemInfo) ? window.CG.systemInfo() : null;
  const dt = info && info.device && info.device.type;
  /* المقاس وحده كفاية: نافذة ٦٠٠+ على أى جنب = ديسكتوب. **مش بنسأل عن اللمس** —
     لابتوبات كتير بشاشة لمس، ودوكيومنت المنصة بيحذر من ده صريح. */
  const desk = dt ? dt === 'desktop' : (Math.min(window.innerWidth || 0, window.innerHeight || 0) >= 600);
  if (desk) { try { document.body.classList.add('desk'); } catch (e) {} }
} catch (e) {}
/* b988 (الإدارة): كشف الرندر السوفتوير. لو المتصفح من غير تسريع رسومات، بابيلون بيرندر
   على المعالج (SwiftShader/llvmpipe) واللعبة تبقى ٢ فريم مهما حسّنا في الكود. بنقولها
   للمستخدم صراحة بدل ما يفتكر إن اللعبة بايظة — ومرة واحدة في الجلسة. */
setTimeout(() => {
  try {
    /* b1224 (الإدارة): **الشريط ده ممنوع يظهر للاعب.** «اللعبة بطيئة» إعلان ضد اللعبة
       على منصة زى كريزى جيم — بيقراها كإن اللعبة مش شغالة. بقى للتطوير بس على
       localhost/127.0.0.1. */
    if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return;
    const gl = String(glRendererFull() || '');
    if (!/swiftshader|llvmpipe|software|basic render|mesa offscreen/i.test(gl)) return;
    try { if (sessionStorage.getItem('ct4.swwarn') === '1') return; sessionStorage.setItem('ct4.swwarn', '1'); } catch (e) {}
    const d = document.createElement('div');
    d.id = 'ct4sw';
    /* b1165 (الإدارة): البوكس كان بيغطى تلث الشاشة فوق النص — بقى شريط رفيع فوق. */
    d.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99998;background:#1b1f2a;color:#fff;border-bottom:1px solid #ffb300;padding:5px 30px 5px 10px;font:11px/1.35 system-ui,sans-serif;direction:rtl;text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
    d.innerHTML = '<span style="font-weight:700;color:#ffb300">من غير تسريع رسومات</span> · المتصفح بيرسم على المعالج فاللعبة بطيئة · فعّل Hardware acceleration من إعدادات كروم'
      + '<button id="ct4swx" style="position:absolute;left:8px;top:4px;background:none;border:0;color:#fff;font-size:18px;cursor:pointer;line-height:1">&times;</button>';
    (document.body || document.documentElement).appendChild(d);
    const x = document.getElementById('ct4swx');
    if (x) x.onclick = () => { try { d.remove(); } catch (e) {} };
  } catch (e) {}
}, 2500);
/* b462: اسم كارت الشاشة الفعلي — أهم سطر تشخيص: لو SwiftShader/llvmpipe يبقى الجهاز
   بيرندر بالسوفتوير ومفيش قصّ هندسة هينفع. بيقرا مرة واحدة وبعدين بيتخزن. */
let glRendererName = null, glRendererRaw = null;
function glRendererFull() {
  /* b990 (الإدارة): الاسم الكامل للرندرر — لازم يتقاس من غير قص، لأن القص لـ٣٠ حرف
     بيقطع كلمة SwiftShader نفسها (اسم ANGLE كامل: "Google, Vulkan 1.3.0 (SwiftShader…")،
     فكشف الرندر السوفتوير كان بيقول «مفيش» على بيئة سوفتوير حقيقية. */
  if (glRendererRaw !== null) return glRendererRaw;
  try {
    const gl = engine && (engine._gl || (engine.getRenderingCanvas && engine.getRenderingCanvas().getContext('webgl2')));
    const dbg = gl && gl.getExtension && gl.getExtension('WEBGL_debug_renderer_info');
    const raw = gl && (dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    glRendererRaw = String(raw || '?').slice(0, 220);
  } catch (e) { glRendererRaw = '?'; }
  return glRendererRaw;
}
function glRenderer() {
  if (glRendererName !== null) return glRendererName;
  try {
    const gl = engine && (engine._gl || (engine.getRenderingCanvas && engine.getRenderingCanvas().getContext('webgl2')));
    const dbg = gl && gl.getExtension && gl.getExtension('WEBGL_debug_renderer_info');
    const raw = gl && (dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    glRendererName = String(raw || '?').replace(/^ANGLE\s*\(/i, '').replace(/\)\s*$/, '').replace(/\s+/g, ' ').trim().slice(0, 30);
  } catch (e) { glRendererName = '?'; }
  return glRendererName;
}
/* b489 (المالك): كارت التشخيص (fps · gl · dpr · rdr · phys) كان ظاهر لكل لاعب.
   بقى مخفي افتراضيًا، وبيظهر بس في نسخة الفحص (?qa=1) أو بمفتاح ?chip=1.
   حساب الـfps ودرجة الجودة شغال زي ما هو لكل لاعب — اللي اتشال هو الرسم. */
const chipAllowed = () => {
  try {
    // b497 (المالك/الإدارة): كارت التشخيص مش بيظهر حتى في نسخة الفحص — لازم ?chip=1 صريح
    return /[?&]chip=1/.test(location.search);
  } catch (e) { return false; }
};
let lastDraw = 0, lastTri = 0, lastFps = 0;
function fpsChipTick(dtMs) {
  try {
    /* b938: القياس والتحكّم التلقائي في الجودة **لازم** يشتغلوا لكل لاعب — كانوا جوه
       بلوك كارت التشخيص اللي بيرجع بدري من غير ?chip=1، فالمستوى التلقائي عمره ما اشتغل. */
    fpsAcc += dtMs; fpsFrames++;
    if (fpsAcc >= 500) {
      const f = fpsFrames * 1000 / fpsAcc;
      lastFps = f; fpsLast = f;
      lastDraw = glFrames ? Math.round(glDraw / glFrames) : 0;
      lastTri = glFrames ? Math.round(glTri / glFrames) : 0;
      glDraw = 0; glTri = 0; glFrames = 0; fpsAcc = 0; fpsFrames = 0;
      autoQualityTick(f);
    }
    if (!chipAllowed()) { if (fpsChip) { fpsChip.remove(); fpsChip = null; } return; }
    if (!fpsChip) {
      fpsChip = document.createElement('div');
      fpsChip.id = 'fpsChip';
      /* b441 (المالك/مينا): الشيب كان سطر واحد ٣١٣ بكسل وبيتقاطع مع شارة التحدي اليومي
         (٣ مشاوير) اللي في نص الشريط. بقى سطرين قصيرين على اليمين، بعرض أقصى ١٤٢
         بكسل، فبيسيب الشارة والعدّاد لوحدهم في النص. */
      fpsChip.style.cssText = 'position:fixed;top:calc(46px + env(safe-area-inset-top));right:8px;z-index:30;' +
        'pointer-events:none;font:700 9px ui-monospace,monospace;color:#9fe8ff;background:rgba(6,11,18,.55);' +
        'border:1px solid rgba(120,190,255,.25);border-radius:6px;padding:1px 5px;direction:ltr;line-height:1.35;' +
        'max-width:132px;white-space:pre-line;text-align:right;';
      document.body.appendChild(fpsChip);
    }
    {
      const fps = lastFps;
      const cv = document.querySelector('canvas');
      const dr = lastDraw;
      const tr = lastTri;
      /* b441: تلات سطور قصيرة بعرض ~١١٨ بكسل بدل سطر واحد ٣١٣ بكسل */
      /* b445: أبطأ ٣ أنظمة في السطر الرابع — من غير الرقم ده أي تحسين أداء تخمين */
      let slow = '';
      try {
        const arr = [];
        for (const k in SYS) arr.push([k, SYS[k].ema]);
        arr.sort((a, b) => b[1] - a[1]);
        const SHORT = { render: 'rdr', physics: 'phys', phys: 'phys', traffic: 'traf', weather: 'wx', peds: 'peds', jobs: 'jobs', sync: 'sync', hud: 'hud', map: 'map', eco: 'eco', audio: 'aud', race: 'race', chals: 'chal', rescue: 'resc', turbo: 'trb', garage: 'gar' };
        slow = '\n' + arr.slice(0, 3).map((x) => (SHORT[x[0]] || x[0].slice(0, 4)) + ' ' + x[1].toFixed(1)).join(' · ');
      } catch (e) {}
      fpsChip.textContent = (fps >= 10 ? Math.round(fps) : fps.toFixed(1)) + ' fps · t' + qTier + '·p' + perfLevel + ' · ' + (q && q.key ? q.key : '?') + '\n' +
        'gl ' + glRenderer() + '\n' +
        (cv ? cv.width + '×' + cv.height : '?') + ' · dpr' + (window.devicePixelRatio || 1) + '\n' +
        's' + renderScale.toFixed(2) + ' · d' + dr + ' · ' + (tr >= 1000 ? Math.round(tr / 1000) + 'k' : tr) + slow;
      /* الدرجة تنزل لوحدها لو الفريم بطيء — بعد أول ٣ ثواني (التحميل مش مقياس) */
      /* b467: النزول تدريجي، وآخر درجة (t4) بتطلب ١٨ إطار/ث ٥ ثواني — مش ٢٥.
         والطلوع محسوب: فوق ٤٥ إطار/ث ١٠ ثواني، درجة واحدة بس، ومش في جلسة نزل فيها مرتين. */
      if (fps > 0 && fps < 25 && performance.now() > 3000) {
        const atFloor = qTier >= QTIERS.length - 2;
        const need = atFloor ? 18 : 25;
        if (fps < need) qBadMs += 500; else qBadMs = 0;
        const limit = atFloor ? 5000 : 2000;
        if (qBadMs >= limit && qTier < QTIERS.length - 1) { qDrops++; setTier(qTier + 1); }
        qGoodMs = 0;
      } else if (fps > 45 && qTier > 0 && qDrops < 2) {
        qBadMs = 0;
        qGoodMs += 500;
        if (qGoodMs >= 10000) setTier(qTier - 1);
      } else { qBadMs = 0; qGoodMs = 0; }
    }
  } catch (e) {}
}

/* b449: LOD بالمسافة لكل نسخة — نفس عدد الأوبجكتس ونفس أماكنها، بس الحاجات
   الصغيرة اللي بعيدة بتتشال من الرسم (مش من المشهد). مفيش نسخ ولا هندسة جديدة،
   فمفيش خطر تغيير شكل: اللي قريب زي ما هو بالظبط. */
const LOD = [];
let lodAcc = 0;
function lodBuild() {
  const specs = [
    [/^acUnit/, 80],        // وحدات تكييف على الأسطح — مش باينة بعد ٨٠م
    [/^tlPostU/, 90],       // عمود إشارة
    [/^lampPostU/, 95],     // عمود نور
    [/^roofDishes/, 110],   // أطباق دش
    [/^palmFronds/, 130],   // قمم النخل — بتفضل مسافة طويلة
    [/^barrier_/, 150],     // حواجز الشارع
    [/^trM/, 150]           // أجزاء المرور
  ];
  for (const m of scene.meshes) {
    const nm = m.name || '';
    let d = 0;
    for (const [re, dd] of specs) { if (re.test(nm)) { d = dd; break; } }
    if (!d || !m.instances || !m.instances.length) continue;
    for (const inst of m.instances) {
      let wm = null;
      try { wm = inst.getWorldMatrix(); } catch (e) { wm = null; }
      if (!wm || !wm.m) continue;
      LOD.push({ inst, x: wm.m[12], z: wm.m[14], d2: d * d, on: true });
    }
  }
  try { if (window.__ct4) window.__ct4.lodCount = LOD.length; } catch (e) {}
}
function lodTick(dt) {
  if (!LOD.length) return;
  lodAcc += dt;
  if (lodAcc < 0.5) return;
  lodAcc = 0;
  const px = taxi.root.position.x, pz = taxi.root.position.z;
  let hidden = 0;
  for (let i = 0; i < LOD.length; i++) {
    const o = LOD[i];
    const dx = o.x - px, dz = o.z - pz;
    const on = (dx * dx + dz * dz) <= o.d2;
    if (on !== o.on) { o.on = on; o.inst.setEnabled(on); }
    if (!on) hidden++;
  }
  lodHidden = hidden;
}
let lodHidden = 0, lodBuilt = false;

function loop() {
  const _t0 = performance.now();
  /* b1011 (المالك): السماء كانت **لون واحد رمادي** — مش عيب تكستشر. قطر القبة ١٤٠٠م
     (نصف قطر ٧٠٠) والـmaxZ بيقصّ على ١٩٠–٢٦٠م، فالقبة كانت بتتقصّ خالص واللي بيبان
     هو `scene.clearColor` (٠٫٥٥، ٠٫٦٥، ٠٫٧٨) — لون واحد مسطح. القبة بتتحجّم كل فريم
     على ٨٢٪ من مدى الكاميرا، فالتدرّج والشمس والسحاب بقوا جوه المدى. */
  try {
    if (skyDome && cam) {
      const want = Math.max(0.05, (cam.maxZ * 0.985) / 700);   // b1015: تلامس الـfar plane بدل ما تقصّ مبانٍ بين ١٦٤ و٢٠٠ م
      if (Math.abs(skyDome.scaling.x - want) > 0.002) skyDome.scaling.set(want, want, want);
    }
  } catch (e) {}
  sysFrameTop = ''; sysFrameTopMs = 0;
  if (!_bootMarked) { _bootMarked = true; try { if (window.__ct4) window.__ct4.bootMs = Math.round(performance.now()); } catch (e) {} }
  modalTick();
  // سقف الـdt كان 0.05 ث و٤ خطوات فيزيا كحد أقصى — على أي جهاز تحت ٢٠ إطار/ث
  // المحاكاة كانت بتمشي أبطأ من الوقت الحقيقي (تسارع ٠→١٠٠ كان بياخد ٣٤ ث بدل ٨).
  // دلوقتي بنسمح للمحاكاة تلحق الوقت الحقيقي لحد ٤ إطار/ث.
  /* b598 (المالك/مينا): «٨٠ ثانية صفر حركة» من غير أي أثر. بقى أي وقفة ٤ ثواني
     والبنزين مضغوط بتتسجل بالإحداثيات وكل اللي لامس العربية في اللحظة دي،
     فلو حصلت تاني نعرف سببها من غير تخمين. */
  function contactSnapshot() {
    const out = [];
    try {
      world.contactPairsWith(taxi.collider, (other) => {
        if (other.handle === groundColliderHandle) return;
        let imp = 0, ny = 0;
        try { world.contactPair(taxi.collider, other, (mm) => { const n = mm.normal(); for (let i = 0; i < mm.numContacts(); i++) imp += Math.abs(mm.contactImpulse(i)) * Math.hypot(n.x, n.z); ny = n.y; }); } catch (err) {}
        out.push({ name: colliderNames.get(other.handle) || 'unlabelled', impulse: Math.round(imp), ny: +ny.toFixed(2) });
      });
    } catch (e) {}
    return out;
  }
  /* b606 (المالك): عربية مرور واقفة (kinematic) كانت بتحبس اللاعب ٨٠ ثانية — مش بتتحرك
     ومش بتعدّي. لو العربية واقفة والبنزين مضغوط عليها أكتر من ٢ ث والعائق عربية مرور،
     بنفكّ التصادم معاها ٢.٥ ث (بتعدّي) وبعدها بنرجّعه زي ما كان. */
  const squeezeList = [];
  let relaxT = 0;
  function relaxTraffic(dt) {
    try {
      const nowMs = performance.now();
      for (let i = squeezeList.length - 1; i >= 0; i--) {
        if (nowMs > squeezeList[i].until) { try { squeezeList[i].c.setSensor(false); } catch (e) {} squeezeList.splice(i, 1); }
      }
      const v = Math.abs(taxi.speed || 0);
      const gas = !!(input && ((input.gas || 0) > 0.1 || (input.throttle || 0) > 0.1));
      if (!(v < 1.0 && gas)) { relaxT = 0; return; }
      relaxT += dt;
      if (relaxT < 2) return;
      world.contactPairsWith(taxi.collider, (other) => {
        const nm = colliderNames.get(other.handle) || '';
        if (!/^trafficCar/i.test(nm)) return;
        try { other.setSensor(true); squeezeList.push({ c: other, until: nowMs + 2500, name: nm }); } catch (e) {}
      });
    } catch (e) {}
  }
  function noteStall(dt) {
    try {
      const v = Math.abs(taxi.speed || 0);
      const gas = (input && ((input.gas || 0) > 0.1 || (input.throttle || 0) > 0.1)) ? 1 : 0;
      if (v < 0.6 && gas) {
        stallT += dt;
        if (stallT > stallPeak) stallPeak = stallT;
        if (stallT >= 4 && !stallRec) {
          const p = taxi.body.translation();
          /* b611: لما التلامس فاضي، لازم نعرف إيه تاني كان بيحصل: بنزين/فرامل/هاند،
             ارتفاع العربية وميلها، والبنزين المتبقي. */
          let tilt = 0;
          try { const q = taxi.root.rotationQuaternion; if (q) { const up = 1 - 2 * (q.x * q.x + q.z * q.z); tilt = +(Math.acos(Math.max(-1, Math.min(1, up))) * 180 / Math.PI).toFixed(0); } } catch (e) {}
          stallRec = { t: +(performance.now() / 1000).toFixed(1), x: +p.x.toFixed(1), z: +p.z.toFixed(1), y: +p.y.toFixed(2), secs: 4, c: contactSnapshot(),
            thr: +(input && input.throttle || 0).toFixed(2), brk: +(input && input.brake || 0).toFixed(2), hand: +(input && input.handbrake || 0).toFixed(2), tilt };
          stallLog.push(stallRec);
          if (stallLog.length > 40) stallLog.shift();
          try { console.warn('[STALL]', JSON.stringify(stallRec)); } catch (e) {}
        } else if (stallRec) stallRec.secs = +stallT.toFixed(1);
      } else { stallT = 0; stallRec = null; }
    } catch (e) {}
  }
  const dt = Math.min(0.25, engine.getDeltaTime() / 1000);
  perfRefreshTick(engine.getDeltaTime());
  glFrames++;
  fpsChipTick(engine.getDeltaTime());   // b436/b439: شيب التشخيص
  fpsRingAdd(engine.getDeltaTime()); autoTierTick(engine.getDeltaTime());
  try { PERFQ.tick(engine.getDeltaTime()); } catch (e) {}
  /* b994 (الإدارة): __ct4.perfReport ماكانش بيتربط — الربط كان في موديول سكوب وقت ما
     window.__ct4 لسه مش موجود، فكان بيرجع undefined ومينا مش قادرة تبعته JSON.
     بقى ربط كسول في أول فريم: أول ما __ct4 يبقى موجود، الدالة بتتحط. */
  try { if (window.__ct4 && typeof window.__ct4.perfReport !== 'function') window.__ct4.perfReport = () => PERFQ.report(); } catch (e) {}
  try { if (window.__ct4 && typeof window.__ct4.errors !== 'function') window.__ct4.errors = () => ERRLOG.slice(); } catch (e) {}   // b785: نافذة fps + التدريج التلقائي
  // واللعبة واقفة (كارت نتيجة/شاشة): المدينة والخريطة بيفضلوا بيتحدّثوا فمش بيبقوا فاضيين
  setZoomable(zoomMenuOpen());
  /* b375: «الرئيسية» في نص السباق كانت بتفتح اللوبي والعدّاد بيكمل وراها (١٨ ثانية اتعدّت
     واللاعب بره). اللوبي مش مصدر وقفة، فالسباق بيقف هنا صراحةً — والأفضل: يتلغي خالص. */
  try { if (race && race.state && race.state() !== 'idle' && elShown('lobby')) race.stop(); } catch (e) {}
  const pausedNow = isPaused();
  /* b383: الساعة الموحّدة — لازم تتزامن في الحلقة (لو التاب اتبيّض الحلقة بتقف فمعالج
     visibilitychange لوحده مش كفاية) وفي المعالج كمان. */
  try { clockSetPaused(pausedNow || docHidden); } catch (e) {}
  // اللافتة مش في اللوبي ولا ورا أي قايمة — مكانها وقت اللعب بس
  // الشيب بيظهر لما اللعبة واقفة ومفيش قايمة/كارت/لوبي قدام اللاعب.
  // (الشرط القديم كان بيمنع الظهور خالص لأن كل مصادر الوقفة مودالات.)
  const chipOn = pausedNow && !elShown('lobby') && !elShown('chals') && !elShown('garage') && !elShown('race')   // b385: الشيب كان بيغطي صفوف التحديات
    && !(screens && screens.isOpen && screens.isOpen())
    && !document.querySelector('.meta-root.on')
    && !(hud && hud.cardOpen && hud.cardOpen());
  if (hud && hud.setPausedChip) hud.setPausedChip(chipOn);
  /* b542 (المالك): الرقم في بيل المحفظة يفضل ظاهر في كل الشاشات والقوايم.
     b390 كان بيخفيه ورا أي قايمة عشان مايتكررش مع بيل الميتا — بيل الميتا لسه فوقه
     (z-index متساوي وهو بعدنا في الـDOM)، فالرقم مش بيتكرر، والقايمة الرئيسية بقى فيها رقم. */
  try {
    const cashEl = document.getElementById('cash');
    if (cashEl && cashEl.style.visibility === 'hidden') cashEl.style.visibility = 'visible';
  } catch (e) {}
  /* b428: واللعبة واقفة ورا القوائم كان المشهد بيترسم ٦٠ مرة/ث بـ~٢٩٠ ألف مثلث —
     الـGPU كله مشغول والنص بيتلخبط. بقى فريم كل MENU_DIV. ?ct4menu=1 يرجّعه زي الأول. */
  if (pausedNow) { try { if (race && race.syncClock) race.syncClock(); } catch (e) {} try { if (chals && chals.syncClock) chals.syncClock(); } catch (e) {} showDrift(false); hud.hideToastGroup?.('rescue'); if (map && map.update) { try { map.update(dt); } catch (e) {} } if ((menuFrame++ % ((elShown('lobby') ? Infinity : menuDiv()))) === 0) renderFrame(); return; }
  menuFrame = 0;
  const inp = readInput();
  /* b420 (المرحلة ١): سواقة آلية على الحلبة — مقود حقيقي على المسار، مش تيلي بورت. */
  if (__CT4_QA_BUILD__ && window.__trackDrive) trackFollow(inp, dt);
  const racePhase = race?.state();
  const raceLocked = racePhase === 'count' || racePhase === 'done';
  if (jobs && jobs.assist && !assistOff) { try { jobs.assist(inp); } catch (e) {} }
  /* b1001 (مينا): مفاتيح عزل — ?traffic=0 و?physics=0 و?peds=0 عشان نقدر نقيس القمامة
     والتجميد لكل نظام لوحده بدل التخمين. */
  /* b1167 (مينا ١٤:٢٠): قائمة الإيقاف كانت مفتوحة والعربية مشيت ٤٤ متر وقبلت راكب —
     الفيزيا والمرور مكانوش بيتوقفوا خالص. دلوقتى: واجهة مفتوحة ⇒ صفر خطوات فيزيا،
     المرور واقف، والسرعة الأفقية بتتصفّر مرة واحدة. */
  const _uiFrozenNow = uiFrozen();
  if (traffic && TRAFFIC_ON && !_uiFrozenNow) upd('traffic', () => traffic.update(dt));
  physAcc += dt;
  if (_uiFrozenNow) {
    physAcc = 0;
    try {
      const lvF = taxi.body.linvel();
      if (Math.abs(lvF.x) > 0.02 || Math.abs(lvF.z) > 0.02) taxi.body.setLinvel({ x: 0, y: lvF.y, z: 0 }, true);
    } catch (e) {}
  }
  /* b840 (المالك/مينا): عدّاد فريمات في الكونسول كل ٥ ثواني — عشان اللي بيختبر يعرف الجهاز
     بيشيل اللعبة على كام فريم. تحت ١٥ فريم اللعبة بتبقى أبطأ من الوقت الحقيقي. */
  try {
    fpsLogN++; fpsLogMs += dt;
    if (fpsLogMs >= 5) { console.info('[cairo-taxi] fps ' + Math.round(fpsLogN / fpsLogMs)); fpsLogN = 0; fpsLogMs = 0; }
  } catch (e) {}
  const _tp = performance.now();
  let steps = 0, driftMeters = 0;
  /* b619 (المالك): سقف ١٥ خطوة في الفريم كان بيدخل حلقة مغلقة — فريم بطيء ⇒ خطوات
     أكتر ⇒ فريم أبطأ. القياس: phys 17.25 مللي/فريم وsteps=15 كل فريم. السقف بقى ٤
     والـaccumulator بيتقصّ عند FIXED×4، فاللعبة تبقى slow-motion خفيف تحت ٢٤ fps
     بدل ما تتجمّد. */
  let teleportClamps = 0;   // b887: عدّاد سقف قفزات السرعة (kinematic push)
  /* b1138 (الإدارة): سقف ٤ خطوات كان بيخلّى أى جهاز تحت ١٥ فريم/ث يشتغل slow-motion
     (قِسنا ٠٫٣ متر فى ٣ ثوانى حقيقية عند fps ١٫٥). السقف بقى ٨، والـaccumulator بيتقصّ
     عند ٠٫٢ ثانية — فالزمن يتقطع بدل ما يتباطأ، ومفيش حلقة موت. */
  while (physAcc >= FIXED && steps < 8) {
    if (__CT4_QA_BUILD__ && qaActive() && window.__qa && window.__qa.__drive) { try { window.__qa.__drive(inp); } catch (e) {} }
    if (autoOn && qaActive()) autoPilot(inp);
    let driving = raceLocked ? { ...inp, throttle: 0, steer: 0, brake: 0, handbrake: true, turbo: false } : inp;
    /* b1105 (الإدارة/مينا): **ممنوع اللاعب يسوق وإحنا لسه بنحمّل المدينة**. كان بيبدأ
       يسوق على شارع فاضى ٤٠ ثانية (العمارات والنخل بيوصلوا بعد ما هو مشى).
       دلوقتى: فرامل ماسكة لحد `__ct4CityAssets.done`، وشريط تقدّم حقيقى من عدّادات
       الـinstaller (واجهات + نخل + بروبس + هورايزون). */
    try {
      const ca = window.__ct4CityAssets;
      /* b1129 (الإدارة): زرار «فرامل يد» كان من غير أى حالة مرئية — واللاعب وقت التحميل
         بيدوس بنزين ومش عارف إن الحارس ماسك الفرامل. الزرار بقى يعكس حالة الحارس. */
      const bhEl = (() => { try { return document.getElementById('bh'); } catch (e) { return null; } })();
      if (ca && !ca.done) {
        if (bhEl && !bhEl.classList.contains('gateon')) { bhEl.classList.add('gateon'); bhEl.setAttribute('aria-pressed', 'true'); }
        driving = { ...driving, throttle: 0, brake: 1, handbrake: true, turbo: false, steer: 0 };
        /* b1106: الزحف ٠٫٧٧ م اتقاس — بنصفّر السرعة الأفقية كمان (مش الرأسية عشان
           العربية تنزل على الأرض عادى). */
        try {
          const lv0 = taxi.body.linvel();
          if (Math.abs(lv0.x) > 0.02 || Math.abs(lv0.z) > 0.02) taxi.body.setLinvel({ x: 0, y: lv0.y, z: 0 }, true);
        } catch (e4) {}
        const nowMs = performance.now();
        if (!window.__ct4LoadHintAt || nowMs - window.__ct4LoadHintAt > 900) {
          window.__ct4LoadHintAt = nowMs;
          const tot = 130 + 1550 + 173 + 5;
          const got = (ca.facades || 0) + (ca.palms || 0) + (ca.props || 0) + (ca.horizon || 0);
          const pct = Math.max(1, Math.min(99, Math.round((got / tot) * 100)));
          window.__ct4LoadPct = pct;
          /* b1127 (مينا): كان عربى ثابت — فى وضع EN بقى إنجليزى سليم. */
          try { if (hud && hud.hint) hud.hint('cityload', (isEn() ? 'Preparing the city · ' : 'بنجهّز المدينة · ') + pct + '%', 2000, 'cityload'); } catch (e3) {}
        }
      } else {
        window.__ct4LoadHintAt = 0;
        if (bhEl && bhEl.classList.contains('gateon')) { bhEl.classList.remove('gateon'); bhEl.setAttribute('aria-pressed', 'false'); }
      }
    } catch (e2) {}
    /* ٨٫١: «بدأت بدري» = أول ٠٫٦ ث بعد GO تسارع ×٠٫٦ */
    if (race && race.inputScale) { const sc = race.inputScale(); if (sc !== 1) driving = { ...driving, throttle: (driving.throttle || 0) * sc }; }
    /* b1144 (مينا): «العربية وقفت والغاز مضغوط» — سطر واحد فى الكونسول بعد ثانية كاملة. */
    try {
      const _thr = (driving && driving.throttle) || 0;
      const _sp = Math.abs(taxi.speed || 0);
      if (_thr > 0.1 && _sp < 0.05 && !driving.handbrake && !(driving.brake > 0.05)) {
        stopDiagT += FIXED;
        if (stopDiagT > 1 && !stopDiagLogged) {
          stopDiagLogged = true;
          let _fuel = null, _job = null, _race = null;
          try { _fuel = eco && eco.state ? Math.round(eco.state().fuel) : null; } catch (e) {}
          try { _job = jobs && jobs.state ? jobs.state().state : null; } catch (e) {}
          try { _race = race && race.state ? race.state() : null; } catch (e) {}
          try { console.warn('[ct4 stop] ' + JSON.stringify({ pos: { x: +taxi.root.position.x.toFixed(1), z: +taxi.root.position.z.toFixed(1), y: +taxi.root.position.y.toFixed(2) }, thr: +_thr.toFixed(2), sp: +_sp.toFixed(2), brake: driving.brake, hand: !!driving.handbrake, steer: driving.steer, fuel: _fuel, job: _job, race: _race, raceLocked, uiFrozen: uiFrozen(), inpBrake: inp && inp.brake, inpHb: !!(inp && inp.handbrake), pinGas: !!(inp && inp.pinGas) })); } catch (e) {}
        }
      } else { stopDiagT = 0; stopDiagLogged = false; }
    } catch (e) {}
    taxi.update(FIXED, driving);
    const v0 = taxi.body.linvel();
    try { PERFQ.physStart(); } catch (e) {}
    if (PHYSICS_ON) world.step();
    try { PERFQ.physEnd(); } catch (e) {}
    taxi.postStep(FIXED, driving, v0);
    /* b1144 (مينا): العربية بتنزل تحت سطح الطريق (y 0.2–0.43 والطريق 0.79) وبتفضل واقفة
       والغاز مضغوط — مش قاعدة بتصفّر السرعة، ده غرق فى الأرض. تصحيح ارتفاع: بنرفعها
       لمستوى الطريق فى نفس مكانها (مش نقلة) وبنصفّر السرعة الرأسية. */
    try {
      const _bt = taxi.body.translation();
      if (_bt.y < 0.55) {
        taxi.body.setTranslation({ x: _bt.x, y: 0.79, z: _bt.z }, true);
        const _lv = taxi.body.linvel();
        taxi.body.setLinvel({ x: _lv.x, y: 0, z: _lv.z }, true);
        if (taxi.syncVisual) taxi.syncVisual();
      }
    } catch (e) {}
    if (taxi.driftActive) { driftAcc += FIXED; driftMeters += taxi.driftSpeed * FIXED; }
    physicsTime += FIXED;
    if (autoOn && qaActive()) taxi.syncVisual();
    // b322: لوجر التوقف الميت — أي هبوط سرعة > ٣٠ كم/س في خطوة واحدة بيتسجّل
    // بالموضع وأسماء كل الكوليدرات الملموسة والسرعة قبل/بعد والزمن.
    {
      const v1ds = taxi.body.linvel();
      const sp0 = Math.hypot(v0.x, v0.z), sp1 = Math.hypot(v1ds.x, v1ds.z);
      if (sp0 - sp1 > 8.33) {
        const tp = taxi.body.translation();
        const touched = [];
        try {
          world.contactPairsWith(taxi.collider, (other) => {
            const t = other.translation();
            touched.push({ name: colliderNames.get(other.handle) || 'unlabelled', x: Math.round(t.x * 10) / 10, y: Math.round(t.y * 100) / 100, z: Math.round(t.z * 10) / 10 });
          });
        } catch (e) {}
        const rec = {
          t: +physicsTime.toFixed(2),
          fromKmh: +(sp0 * 3.6).toFixed(1), toKmh: +(sp1 * 3.6).toFixed(1),
          x: +tp.x.toFixed(2), z: +tp.z.toFixed(2),
          heading: +((Math.atan2(v0.x, v0.z) * 180) / Math.PI).toFixed(0),
          touched,
        };
        deadStops.push(rec);
        if (deadStops.length > 40) deadStops.shift();
        try { console.warn('[DEADSTOP]', JSON.stringify(rec)); } catch (e) {}
      }
    }
    let frameImpulse = 0;
    if (eco) {
      const v1 = taxi.body.linvel();
      // Contact impulse, not frame-to-frame speed loss (braking and governors aren't crashes).
      if (Math.hypot(v1.x - v0.x, v1.z - v0.z) >= 2) {
        let best = null;
        world.contactPairsWith(taxi.collider, (other) => {
          if (other.handle === groundColliderHandle) return;
          // b320: الأرض/الكيرب/الرصيف/منحدرات الميدان مش عوائق — أي تلامس معاها
          // صفر ضرر. قبل كده أي contact بيتبني عليه خبطة، فالضرر كان بيزيد
          // بالسواقة العادية من غير أي خبطة حقيقية.
          const nm = colliderNames.get(other.handle) || '';
          if (HARMLESS_CONTACT.test(nm)) return;
          let impulse = 0;
          let ny = 0;
          world.contactPair(taxi.collider, other, (m) => {
            const normal = m.normal();
            for (let i = 0; i < m.numContacts(); i++) impulse += Math.abs(m.contactImpulse(i)) * Math.hypot(normal.x, normal.z);
            ny = normal.y;
          });
          // تلامس رأسي = نزلة/مطب، مش خبطة في حيطة
          if (Math.abs(ny) > 0.55) return;
          if (!best || impulse > best.impulse) best = { impulse, other, ny };
        });
        if (best) {
          frameImpulse = best.impulse;
          const dv = best.impulse / taxi.body.mass();
          if (eco.impact({ t: physicsTime, dv, realDv: Math.hypot(v1.x - v0.x, v1.z - v0.z), normalY: best.ny, impulse: best.impulse, before: Math.hypot(v0.x,v0.z), /* b899 (مينا): الخبطة كانت بتتسجل 39 → 146 كم/س (دفعة kinematic قبل ما السقف يشتغل).
               بنسجّل **بعد السقف** — نفس الرقم اللي العربية بتمشي بيه فعلًا. */
            after: Math.min(Math.hypot(v1.x, v1.z), Math.hypot(v0.x, v0.z) + 6), shown: Math.abs(taxi.speed || 0), body: colliderNames.get(best.other.handle) || 'unlabelled collider', p: taxi.body.translation(), ...(() => {
              /* b921 (الإدارة): كل خبطة بتسجّل حالة ميش الجسم اللي اتخبط وبعده عنك —
                 عشان نعرف الخبطة كانت على حاجة باينة ولا «شبح». */
              const nm = colliderNames.get(best.other.handle) || '';
              const mm = /trafficCar(\d+)/i.exec(nm);
              if (!mm) return {};
              try {
                const pr = (window.__ct4 && window.__ct4.trafficProbe) ? window.__ct4.trafficProbe() : [];
                const idx = +mm[1];
                const e = pr.find((x) => x && x.i === idx);
                if (!e) return {};
                const tp = taxi.body.translation();
                return { meshOn: !!e.en, meshDist: +Math.hypot((e.x || 0) - tp.x, (e.z || 0) - tp.z).toFixed(1) };
              } catch (err) { return {}; }
            })() }) && audio) audio.crash(Math.min(1, dv / 18));
          // b304: إحساس الخبطة في الإيد — مش موجود على iOS، فالـguard ضروري
          try { if (navigator.vibrate) navigator.vibrate(30); } catch (e) {}
        }
      }
    }
    /* b887 (مينا): الخصوم أجسام kinematic — لما خصم يدخل جوه جسمك، Rapier بيطردك بسرعة
       كبيرة في فريم واحد والـimpulse بيطلع صفر (شوفنا 3.1 → 175.5 كم/س في ٥٠ مللي).
       سقف: زيادة ٦ م/ث بالكتير في الفريم، **وبس** لما مفيش impulse حقيقي —
       الخبطة الحقيقية بتفضل كاملة. ولو الخصم لسه فوقك، دفع بره برفق عشان ما تتزنقش. */
    try {
      const vv = taxi.body.linvel();
      const sp = Math.hypot(vv.x, vv.z), sp0 = Math.hypot(v0.x, v0.z);
      if (sp > sp0 + 6 && frameImpulse < 1) {
        const k = (sp0 + 6) / sp;
        taxi.body.setLinvel({ x: vv.x * k, y: vv.y, z: vv.z * k }, true);
        try { if (race && race.nudgeOffRival) race.nudgeOffRival(); } catch (e) {}
        teleportClamps++;
        if (teleportClamps <= 20) { try { console.warn('[CLAMP]', JSON.stringify({ t: +physicsTime.toFixed(2), fromKmh: +(sp0 * 3.6).toFixed(1), toKmh: +(sp * 3.6).toFixed(1), impulse: frameImpulse })); } catch (e) {} }
      }
    } catch (e) {}
    physAcc -= FIXED; steps++;
  }
  // لو لسه متأخر بعد ١٥ خطوة (جهاز بطيء جدًا) بنسيب الباقي بدل ما نكدّس للأبد
  if (physAcc > 0.2) physAcc = 0.2;
  /* b840 (المالك): ساعة السباق كانت بتتحسب بالـdt الحقيقي والعربية بتتحرك بـsteps ثابتة —
     فتحت ١٥ فريم/ث العدّاد بيجري أسرع من المحاكاة والسباق بيبقى أصعب على الجهاز الضعيف.
     بقى السباق بياخد وقت المحاكاة الفعلي (steps × 1/60) — نفس اللي العربية اتحركت بيه. */
  const simDt = steps * FIXED;
  physStepsLast = steps;
  sysAdd('phys', performance.now() - _tp);
  // لو العربية فضلت مرفوعة على حاجز الرصيف بعد خبطة (بتقف فوقه): نزّلها بلطف
  // بعد ١٫٥ ث من الوقوف فعليًا — مش أثناء نزولها من وضع السبون (ده كان بيغيّر التسارع)
  if (Math.abs(taxi.speed) < 1.0 && taxi.root.position.y > 0.55) perchedT += dt; else perchedT = 0;
  if (perchedT > 1.5) {
    const lv = taxi.body.linvel();
    if (lv.y > -2.5) taxi.body.setLinvel({ x: lv.x, y: -2.5, z: lv.z }, true);
  }
  { const _ts = performance.now(); taxi.syncVisual(); sysAdd('sync', performance.now() - _ts); }
  { const _tl = performance.now(); lodTick(dt); try { updateCityLOD(taxi.root.position.x, taxi.root.position.z); } catch (e) {} sysAdd('lod', performance.now() - _tl); }
  // حدود المدينة: مفيش خروج على الفراغ — بترجّع العربية جوّه مع تنبيه
  {
    // حدود العالم مربوطة بحدود المدينة نفسها (AREA) مش بأرقام ثابتة —
    // الأرقام القديمة (196/166) كانت أصغر من شبكة الشوارع (±470) فكانت
    // بتقفل العربية قبل ما توصل لشوارع زي كورنيش النيل والجمهورية.
    // حدود العالم = حدود الأسفلت المبني. الشوارع الأخيرة على ±450 وعرضها 24م → الأسفلت لـ±462،
    // فالحاجز على ±458 بيسيب اللاعب على آخر شارع وميمنعش الفراغ اللي كان بيوصل له عند ±470.
    const LIM = 458;
    const BX = Math.min(AREA.x1 - 0.5, LIM), BX0 = Math.max(AREA.x0 + 0.5, -LIM), BZ = Math.min(AREA.z1 - 0.5, LIM), BZ0 = Math.max(AREA.z0 + 0.5, -LIM);
    const pp = taxi.root.position;
    if (!padOn && (pp.x > BX || pp.x < BX0 || pp.z > BZ || pp.z < BZ0)) {
      /* b873 (مينا): الحد كان بيصفّر السرعة كل فريم ويثبّت الاتجاه — فالعربية تقف على
         الحد ومش قادرة تلف ولا ترجع. بقى: **دفعة ٤.٥ متر لجوه** على اتجاه العمودي،
         والسرعة والاتجاه زي ما هما. البانر مرة كل ٤ ثواني. */
      const cx = Math.max(BX0, Math.min(BX, pp.x));
      const cz = Math.max(BZ0, Math.min(BZ, pp.z));
      const nx = cx <= BX0 ? 1 : (cx >= BX ? -1 : 0);
      const nz = cz <= BZ0 ? 1 : (cz >= BZ ? -1 : 0);
      const PUSH = 7;   // b874 (مينا): ٤.٥ كانت بتسيب العربية على الحد — ٧ بتدخّلها جوّه.
      const tx = cx + (nx ? nx * PUSH : 0), tz = cz + (nz ? nz * PUSH : 0);
      taxi.body.setTranslation({ x: tx, y: 1.2, z: tz }, true);
      taxi.syncVisual();
      /* b933 (مينا/الإدارة): الرسالة كانت بتتعاد كل ٤ ثواني طول ما العربية على الحد،
         وكانت تطلع مع «رجّعتك للطريق» في نفس اللحظة — فتبان شريطين وتفضل دقيقتين.
         بقت: مرة واحدة عند الخروج (مش كل دفعة)، ٣ ثواني، وبوابة واحدة للرسالتين. */
      if (!boundsWasOut) { boundsWasOut = true; boundsMsg(t('خارج حدود المدينة — رجّعتك جوّه'), 'bounds'); }
    } else if (boundsWasOut) {
      boundsWasOut = false;
    }
  }
  /* b911 (مينا): سوفت لوك عند حواجز حدود المدينة — العربية تقف بوشها في الحاجز واللاعب
     يدوس بنزين/رجوع ٤ دقايق ومفيش حركة. لو واقفة ٣ ث بيدوس وملاصقة للحد → رجّعها لأقرب
     نقطة على طريق جوّه المدينة. */
  {
    const pp = taxi.root.position;
    const nearEdge = Math.abs(pp.x) > 440 || Math.abs(pp.z) > 440;
    const pushing = ((inp && inp.throttle) || 0) > 0.05 || ((inp && inp.brake) || 0) > 0.05;
    const stopped = Math.abs(Number(taxi.speed) || 0) < 0.8;
    /* بساعة الحائط — نفس درس عدّاد الوقوف: dt في الحلقة مش ثانية حقيقية. */
    if (nearEdge && pushing && stopped && !padOn) { if (!edgeStuckAt) edgeStuckAt = performance.now(); } else edgeStuckAt = 0;
    if (edgeStuckAt && performance.now() - edgeStuckAt > 3000) {
      edgeStuckAt = 0;
      let best = null, bd = Infinity;
      for (const st of STREETS) {
        const cx = st.axis === 'z' ? st.c : Math.max(st.from, Math.min(st.to, pp.x));
        const cz = st.axis === 'x' ? st.c : Math.max(st.from, Math.min(st.to, pp.z));
        const d = (cx - pp.x) * (cx - pp.x) + (cz - pp.z) * (cz - pp.z);
        if (d < bd) { bd = d; best = { x: cx, z: cz }; }
      }
      if (best) {
        const tx = Math.max(-450, Math.min(450, best.x)), tz = Math.max(-450, Math.min(450, best.z));
        try { taxi.body.setTranslation({ x: tx, y: 1.2, z: tz }, true); taxi.body.setLinvel({ x: 0, y: 0, z: 0 }, true); taxi.syncVisual(); } catch (e) {}
        boundsMsg(isEn() ? 'Back on the road' : 'رجّعتك للطريق', 'bounds2');
      }
    }
  }
  /* b1107 (الإدارة/مينا): سويتش `?norescue=1` — الإنقاذ التلقائى بيخفى أى قياس زنقة
     (بيتيليپورت ١١٫٧ م في فريم واحد). السويتش بيقفله خالص؛ الإنقاذ اليدوى شغّال عادى. */
  let navRoute = null, navKey = '', navAt = 0;   // b1127: مسار الملاحة على الشوارع
/* b1127 (الإدارة/ماركو): هوك التحقق من السهم — نقاط المسار الحالى، النقطة اللى السهم
   بيشاور عليها، والاتجاه بالدرجات من العربية للنقطة دى (نفس مرجع nav().deg). */
try {
  window.__ct4Nav = () => {
    try {
      const g = (jobs && jobs.goal) ? jobs.goal() : null;
      const p = (taxi && taxi.root) ? taxi.root.position : null;
      const wp = (navRoute && p) ? nextWaypoint(navRoute, { x: p.x, z: p.z }, 8) : null;
      return {
        goal: g ? { x: Math.round(g.x), z: Math.round(g.z) } : null,
        car: p ? { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10 } : null,
        route: (navRoute || []).map((q) => ({ x: Math.round(q.x), z: Math.round(q.z) })),
        routeLen: Math.round(routeLength(navRoute || [])),
        next: wp ? { x: Math.round(wp.x), z: Math.round(wp.z) } : null,
        nextDeg: (wp && p) ? Math.round((Math.atan2(wp.x - p.x, wp.z - p.z) * 180 / Math.PI) * 10) / 10 : null,
        /* nav().deg هو زاوية السهم **بالنسبة لاتجاه العربية** (rel = atan2(dx,dz) − yaw)
           — مش زاوية عالمية. فمقارنته بـnextDeg لوحده مش هتطابق أبدًا. الرقم اللى
           يتقارن هو expectRelDeg ده. */
        carYawDeg: (() => {
          try {
            const q = taxi.root.rotationQuaternion;
            const yaw = q ? Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z)) : (taxi.root.rotation ? taxi.root.rotation.y : 0);
            return Math.round((yaw * 180 / Math.PI) * 10) / 10;
          } catch (e) { return null; }
        })(),
        expectRelDeg: (() => {
          try {
            if (!wp || !p) return null;
            const q = taxi.root.rotationQuaternion;
            const yaw = q ? Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z)) : (taxi.root.rotation ? taxi.root.rotation.y : 0);
            let rel = Math.atan2(wp.x - p.x, wp.z - p.z) - yaw;
            while (rel > Math.PI) rel -= Math.PI * 2;
            while (rel < -Math.PI) rel += Math.PI * 2;
            return Math.round((rel * 180 / Math.PI) * 10) / 10;
          } catch (e) { return null; }
        })()
      };
    } catch (e) { return null; }
  };
} catch (e) {}
const NO_RESCUE = (() => { try { return /(?:^|[?&])norescue=1/.test(location.search); } catch (e) { return false; } })();
  if (NO_RESCUE) { try { window.__ct4NoRescue = true; } catch (e) {} }
  if (rescue && !NO_RESCUE) upd('rescue', () => rescue.update(dt, inp));
  if (turbo) {
    upd('turbo', () => turbo.update(dt, raceLocked ? { ...inp, turbo: false } : inp));
    // دفعة التربو: صوت عند البداية + وهج على الشاشة طول الدفعة
    const ts = turbo.state();
    if (ts.active !== turboWas) {
      turboWas = ts.active;
      if (ts.active && audio && audio.boost) audio.boost();
      try { document.body.classList.toggle('turboboost', ts.active); } catch (e) {}
    }
  }
  if (map) {
    upd('map', () => map.update(dt));
    // سطر التعليمات الطاير فوق الأسفلت اتشال: مكانه شاشة البداية وزرار «؟».
    // أي حد بياخد سكرين شوت في أول ٥ ثواني كان بيشوف صندوق فوق العربية.
    guideAcc = 0;
  }
  /* b815 (الإدارة): لو بانتل مفتوح أو شاشة مفتوحة، الزمن بيتجمّد — عدّاد السباق
     وعدّاد المشوار كانوا بيكملوا والقائمة مفتوحة. */
  if (jobs) upd('jobs', () => jobs.update(jobsClockFrozen() ? 0 : dt));
  if (!uiFrozen()) { kerbWatch(dt); stuckWatch(dt, inp); }
  /* b875 (مينا): فيه زنقة مش بتعدّي على setLinvel خالص — فبننسجّل من حلقة الرندر:
     بنزين مضغوط + سرعة < ١ لمدة ٠٫٥ ث → سطر فيه المكان والسرعة الفعلية وisSleeping وbodyType.
     ولو الجسم نايم بنصحّيه — جسم نايم مش بيتحرك ومش بيتصفّر، فمفيش حاجة تتسجل. */
  try {
    const gasNow = !!((inp && ((inp.throttle || 0) > 0.1 || (inp.gas || 0) > 0.1)));
    const spNow2 = Math.abs(taxi && taxi.speed ? taxi.speed : 0) * 3.6;
    if (gasNow && spNow2 < 1) {
      stallFastT += dt;
      if (stallFastT >= 0.5) {
        stallFastT = 0;
        let lv = null, sleeping = null, bt = null;
        try { lv = taxi.body.linvel(); } catch (e) {}
        try { sleeping = taxi.body.isSleeping ? taxi.body.isSleeping() : null; } catch (e) {}
        try { bt = taxi.body.bodyType ? taxi.body.bodyType() : null; } catch (e) {}
        const p2 = taxi.root.position;
        stallFast.push({
          t: Date.now(), x: +p2.x.toFixed(1), z: +p2.z.toFixed(1), kmh: +spNow2.toFixed(1),
          linvel: lv ? { x: +lv.x.toFixed(2), y: +lv.y.toFixed(2), z: +lv.z.toFixed(2) } : null,
          sleeping, bodyType: bt, race: !!(race && race.state && race.state() !== 'idle')
        });
        if (stallFast.length > 30) stallFast.shift();
        if (sleeping) { try { taxi.body.wakeUp(); } catch (e) {} }
      }
    } else stallFastT = 0;
  } catch (e) {}
  if (daily) { dailyAcc += dt; if (dailyAcc >= 0.25) { const accumulated = dailyAcc, drifting = driftAcc; dailyAcc = driftAcc = 0; daily.tick(accumulated, drifting); } }
  /* b1127 (الإدارة/مينا): السهم كان بيشاور على الهدف بخط مستقيم عبر المبانى، فاللاعب
     بيمشى وراه ويخبط فى حيطة. بقى بيمشى على شبكة الشوارع: بنحسب مسار من العربية للهدف
     كل ثانيتين، والسهم بيشاور على أول نقطة على المسار بعيدة ٨ م. */
  if (hud && hud.setNav) {
    const _g = (jobs && jobs.goal) ? jobs.goal() : null;
    let _navG = _g;
    try {
      if (_g && taxi) {
        const _p = taxi.root.position;
        const _now = performance.now();
        const _key = Math.round(_g.x) + ',' + Math.round(_g.z);
        if (!navRoute || navKey !== _key || _now - navAt > 2000) {
          navKey = _key; navAt = _now;
          navRoute = roadRoute({ x: _p.x, z: _p.z }, _g);
        }
        const _wp = nextWaypoint(navRoute, { x: _p.x, z: _p.z }, 8);
        if (_wp) _navG = { x: _wp.x, z: _wp.z, kind: _g.kind, place: _g.place };
      } else if (!_g) { navRoute = null; navKey = ''; }
    } catch (e) {}
    hud.setNav(_navG, taxi, dt);
  }
  if (eco) upd('eco', () => eco.update(dt, inp));
  if (garage) upd('garage', () => garage.update());
  if (race) { if (race.noteInput) { try { race.noteInput(inp); } catch (e) {} } upd('race', () => race.update(uiFrozen() ? 0 : simDt, inp)); }
  /* b699 (خطة كلود #5): الموتور بيعلى في العد التنازلي — بنمرّر سرعة افتراضية متذبذبة
     لصوت الموتور (السرعة الحقيقية صفر في العد، فالصوت كان بيفضل على السلانسيه). */
  /* b709: slipstream — +٤٪ سقف سرعة وريح أعلى شوية وانت ورا خصم */
  let slipOn = false;
  try { slipOn = !!(race && race.slipstream && race.slipstream()); } catch (e) { slipOn = false; }
  try { taxi.slipCeil = slipOn ? 1.04 : 1; } catch (e) {}
  if (audio) upd('audio', () => {
    let aTaxi = taxi;
    try {
      const rs = race && race.state ? race.state() : null;   // b700: نص مش أوبجكت
      if (rs === 'count') {
        const rev = 9 + 5 * Math.sin(performance.now() / 90);
        aTaxi = { speed: rev, boost: taxi.boost };
      }
    } catch (e) {}
    audio.update(aTaxi, Object.assign({}, inp, { slip: slipOn }));
  });
  if (chals) upd('chals', () => chals.update(dt, driftMeters));
  showDrift(taxi.driftActive);
  upd('peds', () => {
    /* b676: اتجاه العربية من كواتيرنيون الفيزيا (مش root.rotation.y) */
    let hx = 0, hz = 1;
    try {
      const qq = taxi.body.rotation();
      const yaw = Math.atan2(2 * (qq.w * qq.y + qq.x * qq.z), 1 - 2 * (qq.y * qq.y + qq.z * qq.z));
      hx = Math.sin(yaw); hz = Math.cos(yaw);
    } catch (e) {}
    /* b988 (الإدارة): تحديث المشاة بقى مرحلة مقاسة لوحده — ٢٠٠ مشّاء × ٢٣ جزء تحويل في
       الفريم، وده مرشح أول للتكلفة على الـCPU مش على كرت الشاشة. */
    upd('peds', () => peds.update(dt, performance.now() / 1000, q.key === 'mobile' ? taxi.root.position : null,
      (taxi && taxi.root) ? { x: taxi.root.position.x, z: taxi.root.position.z, speed: typeof taxi.speed === 'number' ? taxi.speed : 0, hx, hz } : null));
    /* b676 (المالك/مينا): مشّاي فضل جوّه مساحة العربية → العربية بتفرمل. **مش تصادم**:
       مفيش كوليدر ولا دفع ولا ضرر — بس تخفيض سرعة لحد ما يفتح المسار. متشيلهاش وتقول دي زيادة. */
    try {
      if (peds && peds.carHit && peds.carHit()) {
        const v = taxi.body.linvel();
        const k = 0.80;
        taxi.body.setLinvel({ x: v.x * k, y: v.y, z: v.z * k }, true);
      }
    } catch (e) {}
  });
  if (cam) {
    const base = fovForViewport(engine);
    const enabled = CAMFX_ON && !CAMFX_CALM && camMode === 0;
    const speed = Math.abs(taxi.speed || 0);
    const u = Math.max(0, Math.min(1, (speed - 5) / (26 - 5)));
    const portrait = engine.getRenderHeight() > engine.getRenderWidth();
    const boost = enabled && turbo?.state().active ? 0.14 : 0;
    let extra = enabled ? Math.min(portrait ? 0.20 : 0.16, u * u * (portrait ? 0.09 : 0.06) + boost) : 0;
    /* b699: نبضة البداية — بتضيف لحد ٠٫٠٦ rad وبتخبو خلال ٤٠٠ms */
    if (fovPulseT > 0) { fovPulseT = Math.max(0, fovPulseT - dt); extra += 0.06 * (fovPulseT / 0.4); }
    const step = 0.15 * dt;
    cam.fov += Math.max(-step, Math.min(step, base + extra - cam.fov));
  }
  /* b699: GO = انتقال العد → الجري. النبضة مرة واحدة لكل بداية سباق. */
  try {
    /* b700: race.state() بيرجّع نص، مش أوبجكت — `race.state().state` كان بيطلع undefined فالنبضة عمرها ما اشتغلت */
    const rs = race && race.state ? race.state() : null;
    if (rs === 'run' && prevRaceState === 'count') fovPulseT = 0.4;
    prevRaceState = rs;
  } catch (e) {}
  /* b699/b705: هابتيك الكيرب — ٢٥ms بحد أقصى ٤ مرات في الثانية، وبس لما تكون بسرعة */
  try { kerbHaptic(camFxState.surface, taxi.speed); } catch (e) {}
  { const _tr = performance.now(); updateCamera(dt); renderFrame(); sysAdd('render', performance.now() - _tr); }
  autoGasState.kmh = Math.abs(taxi.speed || 0) * 3.6;   // لسقف البنزين التلقائي
  /* b909: الشرح يقفل أول ما اللاعب يبدأ يسوق فعلاً. */
  try { if (window.__ct4TutDone && document.getElementById('raceTut') && Math.abs(Number(taxi.speed) || 0) * 3.6 > 3) window.__ct4TutDone('drive'); } catch (e) {}
  /* b907: الشرح بعد العدّاد — أول ما السباق يبقى 'run'. */
  try { if (raceTutPending && race && race.state && race.state() === 'run') { raceTutPending = false; showRaceTut(); } } catch (e) {}
  /* b900: وقوف تام ٤٥ ث جوه السباق = زرار إنهاء (مش قفل أوتوماتيكي). */
  try {
    /* b901 (مينا): العدّاد كان بيعدّ بالفريمات فطلع الزرار عند ٢٦ ث بدل ٤٥. بقى بساعة
       الحائط: بنسجّل لحظة أول وقوف، والزرار يظهر بعد **٤٥ ث حقيقية** بالظبط. */
    const inRun = !!(race && race.state && race.state() === 'run');
    const stopped = inRun && Math.abs(Number(taxi.speed) || 0) < 1.0;
    if (stopped) {
      if (!raceIdleAt) raceIdleAt = performance.now();
      if (performance.now() - raceIdleAt >= 45000) showEndRaceBtn(); else hideEndRaceBtn();
    } else { raceIdleAt = 0; hideEndRaceBtn(); }
  } catch (e) {}
  /* b892 (الإدارة/مينا): اللاعب مش عارف إن ▼ معناه رجوع. تلميح مرة واحدة في العمر،
     أول ما العربية تفضل واقفة ~٢٫٥ ث (زنقة)، وبيروح لوحده. */
  try {
    const _sp = Math.abs(taxi.speed || 0);
    const _thr = (inp && (inp.throttle || 0)) > 0.05;
    /* b956 (الإدارة): التلميح كان بيطلع والعربية واقفة **قبل ما اللاعب يسوق أصلًا** —
       يعني أول ٣ ثواني من كل جلسة، فبيبان كأنه رسالة ثابتة على الشاشة. بقى مسلّح
       بس بعد ما اللاعب يعدّي ٢٠ كم/س مرة واحدة. */
    if (_sp * 3.6 > 20) revHintArmed = true;
    if (!revHintArmed) stuckTipT = 0;
    else if (_sp < 1.0 && !_thr && !(race && race.state && race.state() === 'count')) stuckTipT += dt; else stuckTipT = 0;
    if (stuckTipT > 2.5 && !localStorage.getItem('ct4.revhint')) {
      localStorage.setItem('ct4.revhint', '1');
      if (hud && hud.toast) hud.toast('دوس ▼ للرجوع', 4200, 'info', 'revhint');
    }
  } catch (e) {}
  /* b882 (مينا): ١٠٠٪ ضرر = العربية اتدمرت. في السباق: الجولة تخلص بكارت خسارة فورًا.
     بره السباق: تنبيه مرة واحدة (العربية بتزحف لحد الورشة). */
  try {
    const _d = (eco && eco.state) ? eco.state().dmg : 0;
    if (_d >= 0.999) {
      if (race && race.state && race.state() === 'run' && race.breakdown) { race.breakdown(); }
      else if (!window.__ct4WreckedShown) {
        window.__ct4WreckedShown = true;
        if (hud && hud.toast) hud.toast('العربية اتدمرت — روح الورشة', 4200, 'warn', 'wrecked');
      }
    } else if (_d < 0.9) { window.__ct4WreckedShown = false; }
  } catch (e) {}
  noteStall(dt);
  relaxTraffic(dt);
  { const _th = performance.now(); hud.update(dt, taxi, engine); sysAdd('hud', performance.now() - _th); }
  if (eco) {
    const es = eco.state();
    /* b407: كانت بتتكرر كل ١٢ ثانية طول ما التانك تحت ٢٢٪ — اللاعب شافها مرتين ورا بعض.
       بقت مرة واحدة لكل نوبة نقص، وبتترجع بعد التفويلة بس. */
    /* b457: التحذير ده اتشال — economy.js بيدي تحذير واحد بالرقم عند ٢٠٪ وعند ١٠٪،
       وكان الاتنين بيطلعوا مع بعض فوق بعض (ضجيج). التحذير الوحيد بقى هناك. */
    if (es.fuel > 25) fuelWarnShown = false;
    // b321: البانر بقى قابل للضغط ويفتح الورشة (مكان زرار التصليح) — كان بيوعد
    // بحاجة ومفيش قدام اللاعب أي حاجة يعملها
    /* b555 (مينا): البانر كان بيقول «الورشة بتصلحها» ومفيش تصليح بيحصل. بقى بيقول
       الحقيقة: محتاجة تصليح بكام، ومعاك كام، ومفيش تصليح أوتوماتيك. */
    if (es.dmg > 0.5) {
      let rc = 0;
      try { rc = es.repairCost || 0; } catch (e) {}
      let cash = 0;
      try { cash = jobs && jobs.money ? jobs.money() : 0; } catch (e) {}
      const dmgTxt = isEn()
        ? ('Needs a repair · ' + rc + ' EGP' + (cash < rc ? ' · you have ' + cash + ' EGP' : '') + ' · no auto repair')
        : ('محتاجة تصليح · ' + rc + ' ج.م' + (cash < rc ? ' · معاك ' + cash + ' ج.م' : '') + ' · مفيش تصليح أوتوماتيك');
      hud.warn('dmg', dmgTxt, 14000, 'warn', () => { if (meta) meta.open('workshop'); });
    }
  }
  tuneRenderScale(engine.getDeltaTime());
  tuneAdaptive(engine.getDeltaTime());
  perfSample(engine.getDeltaTime(), performance.now() - _t0);
  if (!LOD.length && !lodBuilt && performance.now() > 4000) { lodBuilt = true; try { lodBuild(); } catch (e) {} }
  /* b445: أي فريم > 80ms بيتسجل مع النظام اللي واخد أكبر وقت فيه — النطّات كانت
     بتحصل من غير ما نعرف مين السبب. */
  try {
    const fm = performance.now() - _t0;
    let heap = 0, dMb = 0;
    try {
      if (performance.memory) {
        heap = performance.memory.usedJSHeapSize;
        dMb = _heapPrev ? (heap - _heapPrev) / 1048576 : 0;
        _heapPrev = heap;
      }
    } catch (e) {}
    if (fm > 80) {
      HITCHES.push({ ms: Math.round(fm), top: sysFrameTop || '?', topMs: Math.round(sysFrameTopMs * 10) / 10, heapMb: Math.round(heap / 1048576), dMb: Math.round(dMb * 10) / 10 });
      if (HITCHES.length > 60) HITCHES.shift();
    }
  } catch (e) {}
}

const _tmpTarget = new Vector3();
let cameraProbe, palmCamera, cameraPalmId=null;
function cameraWorldHit(origin,v){
  return world.castShape(origin,{x:0,y:0,z:0,w:1},v,cameraProbe,0,1,true,RAPIER.QueryFilterFlags.ONLY_FIXED,undefined,taxi.collider,taxi.body,c=>c.handle!==groundColliderHandle)?.time_of_impact??1;
}
/* b307: الكاميرا كانت بتدخل جوّه الواجهات. كوليدر الفيزيا للبلوك أضيق من شكل الواجهة،
   فـclearCameraPosition (raycast على كوليدرات الفيزيا) كان بيسيب الكاميرا جوّه الحيط.
   هنا بنقصّ المسافة عند أول مستطيل بلوك (بهامش ٠.٣م) على الخط من العربية للكاميرا. */
function clipCameraToBlocks(p, desired) {
  const blocks = (city && city.BLOCKS) || [];
  if (!blocks.length) return desired;
  const dx = desired.x - p.x, dz = desired.z - p.z;
  if (Math.abs(dx) < 1e-6 && Math.abs(dz) < 1e-6) return desired;
  const M = 0.3;
  let tMin = 1;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (!b) continue;
    const x0 = b.x0 - M, x1 = b.x1 + M, z0 = b.z0 - M, z1 = b.z1 + M;
    let t0 = 0, t1 = 1;
    if (Math.abs(dx) < 1e-6) { if (p.x < x0 || p.x > x1) continue; }
    else {
      let ta = (x0 - p.x) / dx, tb = (x1 - p.x) / dx;
      if (ta > tb) { const s = ta; ta = tb; tb = s; }
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    }
    if (Math.abs(dz) < 1e-6) { if (p.z < z0 || p.z > z1) continue; }
    else {
      let ta = (z0 - p.z) / dz, tb = (z1 - p.z) / dz;
      if (ta > tb) { const s = ta; ta = tb; tb = s; }
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    }
    if (t0 <= t1 && t0 > 0 && t0 < tMin) tMin = t0;
  }
  if (tMin < 1) {
    const k = Math.max(0, tMin - 0.02);
    return new Vector3(p.x + dx * k, desired.y, p.z + dz * k);
  }
  return desired;
}

function clearCameraPosition(p, desired) {
  if (!world || !taxi) return desired;
  cameraProbe ||= new RAPIER.Ball(0.34);
  const origin=new Vector3(p.x,p.y+1.3,p.z);
  let palm=palmCamera?.cast(origin,desired);
  // If the car parks directly by a trunk, start the camera on the desired side
  // rather than placing its center inside the trunk at a zero-length cast.
  if(palm?.t===0){
    const o=palm.o,d=Math.hypot(desired.x-o.x,desired.z-o.z);
    if(d>.01){
      const r=o.radius+.60;
      const shifted=new Vector3(o.x+(desired.x-o.x)*r/d,origin.y,o.z+(desired.z-o.z)*r/d);
      if(!palmCamera.at(shifted).length&&cameraWorldHit(origin,shifted.subtract(origin))>=.999)origin.copyFrom(shifted);
      palm=palmCamera.cast(origin,desired);
    }
  }
  const v=desired.subtract(origin), fixed=cameraWorldHit(origin,v);
  /* b1217 (الإدارة/مينا): الكاميرا كانت بتدخل جوّه عربية مرور. الـraycast بيختبر
     المبانى والنخل بس — عربيات المرور kinematic ومش فى عالم الـraycast. بقى بنقصّ
     مسافة الكاميرا عند أول عربية تقطع الخط، زى المبانى بالظبط. */
  let carT = 1;
  try {
    const cars = (traffic && traffic.cars) || [];
    const ox = origin.x, oz = origin.z, ddx = desired.x - origin.x, ddz = desired.z - origin.z;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i], n = c && c.node;
      if (!n || !n.isEnabled || !n.isEnabled()) continue;
      /* عربية بتعدّى ورا اللاعب مينفعش تشد الكاميرا كل ما تعدّى — بناخد الواقف بس
         (دى الحالة اللى اللاعب بيتزنق فيها والكاميرا بتدخل جوّه عربية). */
      const cs2 = (typeof c.speed === 'number') ? Math.abs(c.speed) : (typeof c.kmh === 'number' ? Math.abs(c.kmh) / 3.6 : 0);
      if (cs2 > 2.5) continue;
      const sp = c.spec || {};
      const hw = (sp.width || 2.0) / 2 + 0.5, hl = (sp.length || 4.6) / 2 + 0.5, hh = (sp.height || 2.1);
      const y0 = n.position.y, y1 = y0 + hh;
      if (origin.y > y1 && desired.y > y1) continue;
      if (origin.y < y0 && desired.y < y0) continue;
      const yaw = n.rotation ? n.rotation.y : 0;
      const cs = Math.cos(-yaw), sn = Math.sin(-yaw);
      const rx = ox - n.position.x, rz = oz - n.position.z;
      const lox = rx * cs - rz * sn, loz = rx * sn + rz * cs;
      const ldx = ddx * cs - ddz * sn, ldz = ddx * sn + ddz * cs;
      let t0 = 0, t1 = 1, ok = true;
      const slabs = [[lox, ldx, -hw, hw], [loz, ldz, -hl, hl]];
      for (let k = 0; k < 2; k++) {
        const o = slabs[k][0], d = slabs[k][1], lo = slabs[k][2], hi = slabs[k][3];
        if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) { ok = false; break; } continue; }
        let ta = (lo - o) / d, tb = (hi - o) / d;
        if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
        if (ta > t0) t0 = ta;
        if (tb < t1) t1 = tb;
      }
      if (ok && t0 <= t1 && t0 > 0.04 && t0 < carT) carT = t0;
    }
  } catch (e) {}
  const t=Math.min(fixed,palm?.t??1,carT);
  cameraPalmId=palm&&palm.t<=fixed?palm.o.id:null;
  if(t>=1&&!palmCamera?.at(desired).length)return desired;
  const f=Math.max(0,t-.23/Math.max(.23,v.length()));
  const result=origin.add(v.scale(f));
  /* مفيش كاميرا جوّه العربية: لو الحيط قرّبها أوي (العربية مزنوقة على الرصيف) بنرفعها
     فوق العربية بدل ما تتدفن في السقف. ساعتها اللاعب محتاج يشوف اللي حواليه أكتر من أي وقت. */
  /* عربيات المرور كمان: الميكروباص الواقف جنب العربية كان بيلبس الكاميرا جوّه سقفه.
     بنختبر الكاميرا في الصندوق المدار لكل عربية مرور، ولو جوّاه بنطلعها فوق سقفها. */
  {
    let lift = 0;
    const cars = (traffic && traffic.cars) || [];
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i], n = c && c.node;
      if (!n || !n.isEnabled || !n.isEnabled()) continue;
      const sp = c.spec || {};
      const halfL = (sp.length || 4.6) / 2 + 0.45, halfW = (sp.width || 2.0) / 2 + 0.45;
      const top = n.position.y + (sp.height || 2.1);
      if (result.y > top + 0.35 || result.y < n.position.y - 0.6) continue;
      const dx = result.x - n.position.x, dz = result.z - n.position.z;
      const yaw = n.rotation ? n.rotation.y : 0;
      const cs = Math.cos(-yaw), sn = Math.sin(-yaw);
      const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
      if (Math.abs(lx) <= halfW && Math.abs(lz) <= halfL) lift = Math.max(lift, top + 1.1);
    }
    if (lift > 0) result.y = lift;
  }
  if (Math.hypot(result.x - p.x, result.z - p.z) < 3.2) {
    const up = new Vector3(origin.x, origin.y + 4.4, origin.z);
    if (cameraWorldHit(origin, up.subtract(origin)) >= .999 && !palmCamera?.at(up).length) return up;
  }
  if(!palmCamera?.at(result).length)return result;
  const y=Math.max(...palmCamera.at(result).map(o=>o.top))+.61;
  const raised=new Vector3(result.x,y,result.z);
  if(!palmCamera.at(raised).length&&cameraWorldHit(result,raised.subtract(result))>=.999)return raised;
  return result;
}

/* متابعة مسار الحلبة: نقطة قدّام العربية بـ١٤ م على المسار، والمقود يلف ناحيتها. */
function trackFollow(inp) {
  const T = window.__trackDrive;
  if (!T || !T.pts || !T.pts.length) return;
  const pts = T.pts, N = pts.length, p = taxi.root.position;
  let wp = T.wp || 0;
  for (let k = 0; k < 8; k++) {
    const d = Math.hypot(pts[wp].x - p.x, pts[wp].z - p.z);
    if (d > 7) break;
    wp = (wp + 1) % N;
  }
  T.wp = wp;
  const ahead = pts[(wp + 2) % N];
  const want = Math.atan2(ahead.x - p.x, ahead.z - p.z);
  let yaw = 0;
  try {
    const r = taxi.body.rotation();
    yaw = Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.z * r.z));
  } catch (e) { yaw = 0; }
  let err = want - yaw;
  while (err > Math.PI) err -= Math.PI * 2;
  while (err < -Math.PI) err += Math.PI * 2;

  let cornerDist = Infinity, cornerAngle = 0;
  for (let k = 1; k < 16; k++) {
    const i = (wp + k) % N, j = (i + 1) % N, m = (j + 1) % N;
    const a1 = Math.atan2(pts[j].x - pts[i].x, pts[j].z - pts[i].z);
    const a2 = Math.atan2(pts[m].x - pts[j].x, pts[m].z - pts[j].z);
    let d = Math.abs(a2 - a1);
    if (d > Math.PI) d = Math.PI * 2 - d;
    if (d > 0.35) { cornerAngle = d; cornerDist = Math.hypot(pts[j].x - p.x, pts[j].z - p.z); break; }
  }
  const BRAKE = 6.0;
  const vSafe = cornerAngle > 1.2 ? 5.5 : cornerAngle > 0.6 ? 7.5 : 12.0;
  let vTarget = 34;
  if (cornerDist < 70) {
    const allowed = Math.sqrt(vSafe * vSafe + 2 * BRAKE * Math.max(0, cornerDist - 4));
    vTarget = Math.min(vTarget, allowed);
  }
  const spdNow = Math.abs(taxi.speed || 0);
  T.vTarget = Math.round(vTarget * 10) / 10;
  T.corner = cornerDist === Infinity ? null : { d: Math.round(cornerDist), deg: Math.round(cornerAngle * 180 / Math.PI) };

  T.stuckT = (spdNow < 2 && (T.dist || 0) > 20) ? (T.stuckT || 0) + 1 / 60 : 0;
  if (T.stuckT > 1.5) { T.revT = 1.4; T.stuckT = 0; }
  if (T.revT > 0) {
    T.revT -= 1 / 60;
    inp.throttle = spdNow <= 0.5 ? 1 : 0;
    inp.brake = spdNow > 0.5 ? 1 : 0;
    inp.steer = -Math.sign(err) * 0.8;
    inp.handbrake = false;
    return;
  }
  inp.handbrake = false;
  inp.steer = Math.max(-1, Math.min(1, err * 1.6));
  if (spdNow > vTarget + 0.4) { inp.throttle = 0; inp.brake = 1; }
  else { inp.brake = 0; inp.throttle = spdNow < vTarget - 1 ? 1 : 0.35; }

  let bd = Infinity;
  for (let k = -4; k <= 30; k++) {
    const i = (wp + k + N) % N;
    const d = (pts[i].x - p.x) ** 2 + (pts[i].z - p.z) ** 2;
    if (d < bd) bd = d;
  }
  const lat = Math.sqrt(bd);
  T.lateral = Math.round(lat * 10) / 10;
  T.samples = (T.samples || 0) + 1;
  if (lat > 8) {
    T.offTrack = (T.offTrack || 0) + 1;
    if (!T.exitAt && (T.dist || 0) > 30) T.exitAt = { wp, x: Math.round(p.x), z: Math.round(p.z), lat: T.lateral, dist: Math.round(T.dist || 0), kmh: Math.round(spdNow * 3.6), deg: Math.round(Math.abs(err) * 180 / Math.PI) };
  }
  const dx = p.x - (T.lx == null ? p.x : T.lx), dz = p.z - (T.lz == null ? p.z : T.lz);
  T.dist = (T.dist || 0) + Math.hypot(dx, dz);
  T.lx = p.x; T.lz = p.z;
  T.laps = Math.floor(T.dist / T.len);
}

function snapCamera() {
  const p = taxi.root.position;
  const qrot = taxi.root.rotationQuaternion || Quaternion.Identity();
  const fwd = new Vector3(0, 0, 1).rotateByQuaternionToRef(qrot, new Vector3());
  camPos = clipCameraToBlocks(p, new Vector3(p.x - fwd.x * 8.0, p.y + 4.0, p.z - fwd.z * 8.0));
  camPos = clearCameraPosition(p,camPos);
  cam.position.copyFrom(camPos);
  camLook = new Vector3(p.x + fwd.x * 7.0, p.y + 0.55, p.z + fwd.z * 7.0);
  // رجّة خفيفة لما البنزين مضغوط والعربية مسدودة على حافة — إحساس مش فيزيا
  /* patch: بدل Math.random — موجات ثابتة. العشوائي كل فريم بيقرأ كأنه تقطيع. */
  const ks = (CAMFX_ON && !CAMFX_CALM && rescue) ? rescue.kerbShake() : 0;
  if (ks > 0) {
    shakeT += 0.016;
    camLook.x += Math.sin(shakeT * 37.1) * ks;
    camLook.y += Math.sin(shakeT * 53.7 + 1.1) * ks * 0.5;
    camLook.z += Math.cos(shakeT * 43.3 + 2.3) * ks;
  }
  cam.setTarget(camLook);
}

function updateCamera(dt) {
  const p = taxi.root.position;
  if (camMode !== 0) cam.upVector.set(0, 1, 0);   // b335: كاميرات الـQA مش بتاخد ميل
  // b314: كاميرا QA ثابتة حوالين العربية — الزاوية/المسافة/الارتفاع بأيدينا عشان
  // نقدر نصوّر العربية من ٣/٤ قدام من غير ما نسوق. للـQA بس (?qa=1).
  if (camMode === 7 && camOverride) {
    const a = camOverride.az * Math.PI / 180;
    const d = camOverride.dist, h = camOverride.h;
    cam.position.copyFrom(clearCameraPosition(p, new Vector3(p.x + Math.sin(a) * d, p.y + h, p.z + Math.cos(a) * d)));
    cam.setTarget(new Vector3(p.x, p.y + 0.72, p.z));
    camPos.copyFrom(cam.position); return;
  }
  const qrot = taxi.root.rotationQuaternion || Quaternion.Identity();
  const fwd = new Vector3(0, 0, 1).rotateByQuaternionToRef(qrot, new Vector3());
  const speedF = Math.min(1, Math.abs(taxi.speed) / 26);
  if (camMode === 3) {
    cam.position.copyFrom(clearCameraPosition(p,new Vector3(p.x+11,p.y+4.2,p.z+9)));
    cam.setTarget(new Vector3(p.x, p.y + 0.9, p.z));
    camPos.copyFrom(cam.position); return;
  }
  if (camMode === 4) {
    cam.position.set(p.x + 0.1, p.y + 34, p.z + 26);
    cam.setTarget(new Vector3(p.x, p.y, p.z - 4));
    camPos.copyFrom(cam.position); return;
  }
  if (camMode === 6 && dbgLook) {
    cam.position.set(dbgLook[0], dbgLook[1], dbgLook[2]);
    cam.setTarget(new Vector3(dbgLook[3], dbgLook[4], dbgLook[5]));
    camPos.copyFrom(cam.position); return;
  }
  if (camMode === 5) {
    cam.position.set(DBG.x, DBG.y, DBG.z);
    cam.setTarget(new Vector3(DBG.x + Math.sin(DBG.yaw) * 12, DBG.y, DBG.z + Math.cos(DBG.yaw) * 12));
    camPos.copyFrom(cam.position); return;
  }
  if (camMode === 2) {
    const a = performance.now() / 6000;
    const r = 12;
    cam.position.copyFrom(clearCameraPosition(p,new Vector3(p.x+Math.cos(a)*r,p.y+5.5,p.z+Math.sin(a)*r)));
    cam.setTarget(new Vector3(p.x, p.y + 1.0, p.z));
    camPos.copyFrom(cam.position);
    return;
  }
  // كاميرا المطاردة: أبعد وأعلى شوية عشان العربية تاخد الربع السفلي بس
  // والطريق قدامها يبان (كانت 8.4/3.5 والعربية كانت بتغطي تلت الشاشة)
  /* b304: ٨م ورا و٤م فوق بدل 11.8/5.0 — مع الـFOV الجديد ده اللي بيخلّي العربية في التلت
     السفلي من غير ما تبقى بعيدة. التنعيم أسّي: 1-exp(-k·dt) بـk=8 للمكان وk=12 للتصويب. */
  /* b408: في اللفات الحادة كانت الكاميرا قريبة جدًا وبتقص العربية (مينا). بنبعد
     وبنعلي شوية مع معدل الدوران — أقل من متر ونص، وبيرجع لطبيعته في الخط المستقيم. */
  const turnYaw = Math.abs(taxi.speed || 0) > 1 ? Math.abs(taxi.body.angvel().y) : 0;
  const turnK = Math.min(1, turnYaw * 0.9);
  const back = camMode === 1 ? 2.4 : 8.0 + speedF * 0.8 + turnK * 1.4;   // patch: مع الـFOV الأوسع العربية كانت بتصغر ٢٤٪؛ ٠.٨ بتخليها ١٧٪
  /* b1213 (الإدارة): الكاميرا كانت عالية (٤م) فالعجل مستحيل يبان. الارتفاع نزل ٣٧٪
     لـ٢٫٥م، وفيه إزاحة جنب ١٫١م = زاوية ٣/٤ من ورا بدل لقطة عمودية. */
  /* b1216 (الإدارة/مينا): «الكاميرا مش ٣/٤، هى ورا العربية بالظبط». الحساب: إزاحة
     جنب ١٫١م على مسافة ٨م = **زاوية ٧٫٨° بس** — مش ٣/٤. الزاوية الحقيقية ٣/٤
     (٢٥–٣٠°) على مسافة ٨م محتاجة إزاحة **٣٫٢م**، والارتفاع ٢٫٣م عشان العجل يبان.
     ?camside= للتجربة. */
  const _cs = (() => { try { const v = new URLSearchParams(location.search).get('camside'); return v === null ? null : Math.max(0, Math.min(6, +v)); } catch (e) { return null; } })();
  const height = camMode === 1 ? 1.65 : 2.3 + speedF * 0.22 + turnK * 0.22;
  const side = camMode === 1 ? 0 : (_cs == null ? 3.2 : _cs);
  const desired = clipCameraToBlocks(p, new Vector3(p.x - fwd.x * back + fwd.z * side, p.y + height, p.z - fwd.z * back - fwd.x * side));
  const lerp = 1 - Math.exp(-8 * dt);
  camPos = clearCameraPosition(p,Vector3.Lerp(camPos,desired,lerp));
  cam.position.copyFrom(camPos);
  /* الكاميرا لما تتسحب لبره (حيطة/رصيف) بتبقى قريبة وعالية، ووقتها الهدف اللي
     قدامها لازم يبعد — وإلا سقف العربية هو اللي يملأ الشاشة واللاعب مش شايف شارع.
     الهدف العادي (11.8 م ورا) زي ما هو بالحرف. */
  const camDist = Vector3.Distance(p,camPos);
  const camHigh = Math.max(0, camPos.y - p.y);
  const horiz = Math.hypot(camPos.x - p.x, camPos.z - p.z);
  /* نقطة التصويب بتتغير بشكل متصل مع مسافة الكاميرا، مفيش قفزة عند رقم:
     قريبة جدًا (الكاميرا فوق العربية) نصوّب ٢.٥م عشان العربية تفضل في الكادر،
     وكل ما نبعد نصوّب أبعد لحد ٦.٥م عشان السقف ما يملاش الشاشة. */
  const tAim = Math.min(1, horiz / 8);
  const nearAim = 2.5 + 4.0 * (tAim * tAim * (3 - 2 * tAim));      // smoothstep
  const normalAim = Math.min(7, Math.max(0, camDist - 4) * 0.8);
  const lookAhead = Math.max(normalAim, nearAim);
  /* وبنرفعها شوية كمان كل ما تقرب، عشان تشوف فوق سقف العربية بدل ما تبص عليه */
  /* b304: الحد ده كان مظبوط على مسافة 11.8؛ بعد ما بقت 8 كان بيلقط في كل لقطة ويرفع الكاميرا
     لـ5+ على طول. بقى 6.5 عشان يشتغل بس لما حيطة/رصيف يقرّبوا الكاميرا فعلاً. */
  /* b1213 (الإدارة/مينا): الرفعة دى كانت بترفع الكاميرا لـ٤+ متر لما حيطة تقرّبها —
     فبعد أى خبطة اللقطة بتبقى من فوق. السقف بقى ٢٫٦م والرفعة ١٫٢م. */
  if (camDist < 6.5) {
    const lift = Math.min(1.2, (6.5 - camDist) * 0.22);
    if (camPos.y < p.y + 2.6 + lift) { camPos.y = p.y + 2.6 + lift; cam.position.copyFrom(camPos); }
  }
  _tmpTarget.set(p.x + fwd.x * lookAhead, p.y + 0.70, p.z + fwd.z * lookAhead);
  camLook = Vector3.Lerp(camLook, _tmpTarget, 1 - Math.exp(-12 * dt));
  /* b335: إحساس السرعة — اهتزاز خفيف بيزيد مع السرعة، وميل في المنعطفات.
     كود بحت: مفيش أصول ولا ملفات، والتكلفة حسبة رياضية على الفريم. */
  const sfN = Math.min(1, Math.abs(taxi.speed || 0) / 26);
  shakeT += dt;
  /* patch: الاهتزاز بيتفاوت بالسطح (طريق/ميدان/رصيف/كيرب) وبياخد رجّة الكيرب من rescue */
  const fxEnabled = CAMFX_ON && !CAMFX_CALM && camMode === 0;
  const surf = fxEnabled ? camFxSurface(p.x, p.z) : 'road';
  let amp = CAMFX_AMP[surf] * (surf === 'road' ? sfN * sfN : Math.min(1, Math.abs(taxi.speed || 0) / 8));
  amp = Math.max(amp, Math.min(0.05, rescue ? rescue.kerbShake() : 0));
  /* b740: رجّة الخبطة — بتنطفي في ~٠.٣٥ ث */
  if (taxi && taxi.impactShake > 0.0005) { amp = Math.max(amp, Math.min(0.05, taxi.impactShake)); taxi.impactShake *= Math.exp(-dt * 8); }
  if (!fxEnabled) amp = 0;
  if (amp > 1e-4) {
    cam.position.x += Math.sin(shakeT * 41.3) * amp;
    cam.position.y += Math.sin(shakeT * 57.7 + 1.7) * amp * 0.6;
    cam.position.z += Math.cos(shakeT * 47.9 + 3.1) * amp;
  }
  /* patch: الميل من معدل الدوران الحقيقي (yaw rate × سرعة = تسارع جانبي) مش من زاوية الدركسيون،
     فالعربية مش بتميل وهي بتزحلق من غير ما تلف. */
  let yawRate = 0;
  if (Math.abs(taxi.speed || 0) > 1) { try { yawRate = taxi.body.angvel().y; } catch (e) { yawRate = 0; } }
  const rollWant = !fxEnabled ? 0 : Math.max(-CAMFX_ROLL_MAX, Math.min(CAMFX_ROLL_MAX,
    CAMFX_ROLL_SIGN * (taxi.speed || 0) * yawRate * CAMFX_ROLL_K));
  rollCur = fxEnabled ? rollCur + (rollWant - rollCur) * Math.min(1, dt * 7) : 0;
  camFxState.amp = amp; camFxState.roll = rollCur; camFxState.surface = surf; camFxState.fov = cam ? cam.fov : 0;
  // Babylon 7.54 TargetCamera.setTarget resets z. Apply the bounded roll after it;
  // updateUpVectorFromRotation then derives the view's up vector from that rotation.
  cam.setTarget(camLook);
  cam.rotation.z = rollCur;
}

boot().catch(fail);
