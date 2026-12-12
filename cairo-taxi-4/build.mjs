import { build } from 'esbuild';
import { copyFileSync, mkdirSync, rmSync, readdirSync, readFileSync, writeFileSync, statSync } from 'fs';
const out = 'dist';
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
// اللعبة بتشتغل على WebGL (new Engine) ومفيش WebGPU خالص، فشيدرز WGSL
// (346KB مفكوك) بتتحمّل وما بتستخدمش أبدًا. بنستبدل مجلد ShadersWGSL بملف فاضي.
const dropWGSL = {
  name: 'drop-wgsl',
  setup(b) {
    b.onResolve({ filter: /ShadersWGSL/ }, (a) => ({ path: a.path, namespace: 'empty-shader' }));
    b.onLoad({ filter: /.*/, namespace: 'empty-shader' }, () => ({ contents: 'export {};', loader: 'js' }));
  }
};
for(const qa of [false,true])await build({
  plugins: [dropWGSL],
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife',
  loader: { '.wasm': 'file' },
  target: ['es2020'], outfile: `${out}/bundle.b200${qa?'.qa':''}.js`, define:{__CT4_QA_BUILD__:String(qa)}, legalComments: 'none', logLevel: 'warning'
});
copyFileSync('public/index.html', `${out}/index.html`);
try { mkdirSync(`${out}/thumbs`, { recursive: true }); for (const f of readdirSync('public/thumbs')) copyFileSync('public/thumbs/' + f, `${out}/thumbs/` + f); } catch (e) {}
for (const f of readdirSync('public/assets/fonts')) copyFileSync('public/assets/fonts/' + f, `${out}/${f}`);
copyFileSync('public/assets/env/environmentSpecular.env', `${out}/environmentSpecular.env`);
// فيزيا Rapier: الـwasm بقى ملف منفصل (كان base64 جوّه الـJS) — يتنسخ لكل مكان فيه باندل
for (const f of readdirSync(out)) if (f.endsWith('.wasm')) {
  copyFileSync(`${out}/${f}`, `../${f}`);
  copyFileSync(`${out}/${f}`, f);
}
// صفحة الديف بتقدم من نفس المجلد، فلازم نفس الأصول موجودة جنبها بالظبط —
// كان فيه env.b1.env قديم بس، فبيئة الإضاءة كانت 404 على مسار الديف لوحده.
copyFileSync('public/assets/env/environmentSpecular.env', 'environmentSpecular.env');
for (const f of readdirSync('public/assets/fonts')) copyFileSync('public/assets/fonts/' + f, f);

// ---------- صفحة واحدة للكل ----------
// المصدر الوحيد للستايل والواجهة هو public/index.html.
// الصفحتين المنشورتين بيتولّدوا منه هنا، فمستحيل يختلفوا عنه تاني.
const pageSrc = readFileSync('public/index.html', 'utf8');
const styleOf = (html) => {
  const a = html.indexOf('<style>'), z = html.indexOf('</style>');
  return a < 0 || z < 0 ? '' : html.slice(a, z);
};
// صفحة الديف المقيّدة = المصدر زي ما هو
writeFileSync('index.html', pageSrc);
// الصفحة العامة: من غير مفتاح، وعامل الخدمة من جذر الموقع
const gStart = pageSrc.indexOf('<!--GATE:START-->');
const gEnd = pageSrc.indexOf('<!--GATE:END-->') + '<!--GATE:END-->'.length;
if (gStart < 0 || gEnd <= gStart) throw new Error('gate markers not found in public/index.html');
const openLoader = '<script>\n/* النسخة العامة: اللعبة بتتحمل على طول من غير مفتاح (والحارس بيسبق التحميل). */\nct4Load();\n</script>';
let rootPage = pageSrc.slice(0, gStart) + openLoader + pageSrc.slice(gEnd);
rootPage = rootPage.replace(/\.\.\/sw\.js/g, 'sw.js').replace(/scope: '\.\.\/'/g, "scope: './'");
writeFileSync('../index.html', rootPage);

// 3) تحقق: الستايل والواجهة متطابقين في الصفحتين المنشورتين
const check = (file) => {
  const h = readFileSync(file, 'utf8');
  if (styleOf(h) !== styleOf(pageSrc)) throw new Error('stylesheet drift: ' + file);
  if (!h.includes("var B = 'b200'")) throw new Error('bundle ref missing: ' + file);
  return true;
};
check('index.html'); check('../index.html');
if (!readFileSync('../index.html', 'utf8').includes("var B = 'b200'")) throw new Error('root page bundle ref');
if (readFileSync('../index.html', 'utf8').includes('k4dc15ee')) throw new Error('root page still gated');
if (!readFileSync('index.html', 'utf8').includes('k4dc15ee')) throw new Error('dev page lost its gate');
console.log('pages ok: dev + public generated from public/index.html');
// QA-only source must not leak into the production artifact.
const btxt=readFileSync(`${out}/bundle.b200.js`,'utf8');
const qtxt=readFileSync(`${out}/bundle.b200.qa.js`,'utf8');
for(const hk of ['boardTest','fineProbe','raceStart','raceFinish','trafficModelProbe','trafficProbe','audioProbe','speedProbe','chalFinish','chalState','chalReset','texProbe','__ct4traffic']){
  if(btxt.includes(hk)||!qtxt.includes(hk))throw new Error('QA bundle separation failed: '+hk);
}
copyFileSync(`${out}/bundle.b200.qa.js`,'bundle.b200.qa.js');
copyFileSync(`${out}/bundle.b200.qa.js`,'../bundle.b200.qa.js');
console.log('QA hooks verified only in opt-in bundle');
// الباندل اللي الصفحة بتطلبه لازم يتشحن مع نفس الكوميت، في المكانين — وإلا الصفحة بتفتح على 404
for (const f of ['bundle.b200.js','../bundle.b200.js']) copyFileSync(`${out}/bundle.b200.js`, f);
{
  for (const f of [`${out}/bundle.b200.js`,'bundle.b200.js','../bundle.b200.js']) {
    const sz = statSync(f).size;
    if (sz < 100000) throw new Error('bundle missing or truncated: ' + f);
    console.log('bundle ok: ' + f + ' (' + Math.round(sz / 1024) + ' KB)');
  }
}
// 5) رقم البيلد المنشور: الصفحة بتقارن نفسها بيه وبتحدّث لو كانت قديمة
const ver = JSON.stringify({ build: 'b200', at: new Date().toISOString() });
for (const f of [`${out}/version.json`, 'version.json', '../version.json']) writeFileSync(f, ver);
console.log('version.json ok: ' + ver);
// 6) رقم البيلد لازم يكون واحد في كل مكان
{
  const tag = 'b200';
  const mainJs = readFileSync('src/main.js', 'utf8');
  if (!mainJs.includes("const BUILD = '" + tag + "'")) throw new Error('BUILD tag mismatch in src/main.js');
  const sw = readFileSync('../sw.js', 'utf8');
  if (sw.includes("addEventListener('fetch'")) throw new Error('sw.js must not intercept fetches');
  if (!sw.includes('unregister')) throw new Error('sw.js must unregister itself');
  if (!readFileSync('index.html', 'utf8').includes("var B = '" + tag + "'")) throw new Error('index.html tag mismatch');
  console.log('tag ok: ' + tag + ' in main.js + index.html + sw.js + version.json');
}
