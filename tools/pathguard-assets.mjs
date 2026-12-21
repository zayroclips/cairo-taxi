#!/usr/bin/env node
/* حارس النشر — الأصول والإصدار.
   بيشتغل قبل الـpush، وأي فشل = وقف (exit 1)، مش تحذير.

   ليه: مجلد أصول ناقص أو رقم بيلد مش مطابق بيخلي الوكيل يشخّص على بيلد قديم،
   واللاعب يفتح اللعبة ناقصة. الحارس ده بيقفل التلات أبواب:

   ١) كل .glb/.webp/.png/.jpg/.svg مذكور في الباندل أو الصفحة موجود فعلاً في شجرة النشر،
      و models/ و assets/ مش فاضيين.
   ٢) رقم البيلد في version.json = اسم الباندل اللي index.html بيناديه = الباندل الموجود.
   ٣) رقم البيلد أعلى من اللايف (رفع بيلد بنفس الرقم = اللايف مش بيتغيّر).

   الاستخدام:  node tools/pathguard-assets.mjs [--game cairo-taxi-4] [--no-live] */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const argOf = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const GAME = argOf('--game', 'cairo-taxi-4');
const skipLive = args.includes('--no-live');
const root = process.cwd();
const game = path.join(root, GAME);
const problems = [];
const ok = (m) => console.log('ok    ' + m);
const bad = (m) => { problems.push(m); console.log('FAIL  ' + m); };

if (!fs.existsSync(game)) { console.error('FAIL  مفيش مجلد اللعبة: ' + game); process.exit(1); }

/* ---------- ٢) الإصدار: version.json = index.html = الباندل ---------- */
let build = null;
try {
  const v = JSON.parse(fs.readFileSync(path.join(game, 'version.json'), 'utf8'));
  build = String(v.build || '').trim();
  if (!/^b\d+$/.test(build)) bad('version.json.build مش بالشكل bNNN: ' + JSON.stringify(v.build));
  else ok('version.json.build = ' + build);
} catch (e) { bad('version.json مش مقروء: ' + e.message); }

const idx = fs.readFileSync(path.join(game, 'index.html'), 'utf8');
const mB = idx.match(/var\s+B\s*=\s*'([^']+)'/);
if (!mB) bad('index.html مفيهوش var B = \'bNNN\'');
else {
  const pageBuild = mB[1];
  if (build && pageBuild !== build) bad('index.html بيحمّل ' + pageBuild + ' و version.json بيقول ' + build);
  else ok('index.html و version.json على نفس البيلد (' + pageBuild + ')');
  const bundle = path.join(game, 'bundle.' + pageBuild + '.js');
  if (!fs.existsSync(bundle)) bad('الباندل اللي الصفحة بتناديه مش موجود: bundle.' + pageBuild + '.js');
  else ok('الباندل المطلوب موجود: bundle.' + pageBuild + '.js (' + fs.statSync(bundle).size + ' بايت)');
}

/* ---------- ١) الأصول: كل مرجع موجود ---------- */
const bundleName = mB ? mB[1] : build;
const bundleFile = path.join(game, 'bundle.' + bundleName + '.js');
const sources = [idx];
if (fs.existsSync(bundleFile)) sources.push(fs.readFileSync(bundleFile, 'utf8'));
const MEDIA = /["'`(]([\w./-]+\.(?:glb|webp|png|jpg|jpeg|svg|env|wasm))["'`)]/g;
const refs = new Set();
for (const src of sources) for (const m of src.matchAll(MEDIA)) {
  let u = m[1];
  if (/^https?:|^data:|^blob:/.test(u)) continue;
  u = u.replace(/^\.?\//, '');
  refs.add(u);
}
/* أسماء زي _px.jpg أو .b117.jpg بتتبني وقت التشغيل من قوالب، مش ملفات في الشجرة.
   بنفحص بس اللي شكله مسار حقيقي: فيه مجلد، أو امتداد لازم يكون ملف (.glb/.wasm/.env). */
const isRealRef = (u) => (u.includes('/') && !/[\\/]$/.test(u) && !/[\\/][.-]/.test(u)) || (/^[A-Za-z0-9][A-Za-z0-9._-]{2,}\.(glb|wasm|env)$/i.test(u));
const missing = [];
for (const u of refs) {
  if (!isRealRef(u)) continue;
  const candidates = [path.join(game, u), path.join(game, 'models', path.basename(u)), path.join(game, 'assets', u), path.join(root, u)];
  if (!candidates.some((p) => fs.existsSync(p))) missing.push(u);
}
if (!refs.size) bad('مفيش أي مرجع أصول اتلقى في الباندل/الصفحة — الفحص مش شايف حاجة');
else if (missing.length) bad('مراجع أصول مش موجودة في شجرة النشر (' + missing.length + '): ' + missing.slice(0, 8).join(', '));
else ok('كل مراجع الأصول الموجودة كملفات (' + [...refs].filter(isRealRef).length + ') موجودة — واتخطّى ' + [...refs].filter((u)=>!isRealRef(u)).length + ' اسم مبني وقت التشغيل');

for (const dir of ['models', 'assets']) {
  const p = path.join(game, dir);
  const n = fs.existsSync(p) ? fs.readdirSync(p, { recursive: true }).filter((f) => fs.statSync(path.join(p, f)).isFile()).length : 0;
  if (!n) bad('مجلد ' + dir + '/ فاضي أو مش موجود — مجلد أصول ناقص ميتنشرش');
  else ok(dir + '/ فيه ' + n + ' ملف');
}

/* ---------- ٣) البيلد أعلى من اللايف ---------- */
if (!skipLive && build) {
  const url = argOf('--live', 'https://zayroclips.github.io/cairo-taxi/cairo-taxi-4/version.json');
  try {
    const r = await fetch(url + '?x=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) bad('مش قادر أقرا اللايف (' + r.status + ') — من غير مقارنة مفيش ضمان إن اللايف هيتغيّر');
    else {
      const live = String((await r.json()).build || '');
      const num = (s) => Number(String(s).replace(/\D/g, '')) || 0;
      if (num(build) <= num(live)) bad('البيلد ' + build + ' مش أعلى من اللايف ' + live + ' — اللايف مش هيتغيّر');
      else ok('البيلد ' + build + ' أعلى من اللايف ' + live);
    }
  } catch (e) { bad('مش قادر أوصل للايف: ' + e.message + ' — من غير مقارنة مفيش ضمان'); }
}

console.log('');
if (problems.length) { console.error('STOP: ' + problems.length + ' مشكلة — النشر يتوقف.'); process.exit(1); }
console.log('CHECK_ASSETS_OK ' + build + ' refs=' + refs.size);
