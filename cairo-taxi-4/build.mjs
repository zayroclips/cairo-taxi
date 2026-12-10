import { build } from 'esbuild';
import { copyFileSync, mkdirSync, rmSync, readdirSync, readFileSync, writeFileSync } from 'fs';
const out = 'dist';
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife',
  target: ['es2020'], outfile: `${out}/bundle.b107.js`, legalComments: 'none', logLevel: 'warning'
});
copyFileSync('public/index.html', `${out}/index.html`);
for (const f of readdirSync('public/assets/fonts')) copyFileSync('public/assets/fonts/' + f, `${out}/${f}`);
copyFileSync('public/assets/env/environmentSpecular.env', `${out}/environmentSpecular.env`);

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
const gStart = pageSrc.indexOf('<script>', pageSrc.indexOf('حماية مرحلة التطوير') - 200);
const gEnd = pageSrc.indexOf('</script>', gStart) + '</script>'.length;
if (gStart < 0 || gEnd <= gStart) throw new Error('gate script not found in public/index.html');
const openLoader = '<script>\n/* النسخة العامة: اللعبة بتتحمل على طول من غير مفتاح. */\n' +
  '(function () { document.write(\'<scr\' + \'ipt src="bundle.b107.js"></scr\' + \'ipt>\'); })();\n</script>';
let rootPage = pageSrc.slice(0, gStart) + openLoader + pageSrc.slice(gEnd);
rootPage = rootPage.replace(/\.\.\/sw\.js/g, 'sw.js').replace(/scope: '\.\.\/'/g, "scope: './'");
writeFileSync('../index.html', rootPage);

// 3) تحقق: الستايل والواجهة متطابقين في الصفحتين المنشورتين
const check = (file) => {
  const h = readFileSync(file, 'utf8');
  if (styleOf(h) !== styleOf(pageSrc)) throw new Error('stylesheet drift: ' + file);
  if (!h.includes('bundle.b107.js')) throw new Error('bundle ref missing: ' + file);
  return true;
};
check('index.html'); check('../index.html');
if (!readFileSync('../index.html', 'utf8').includes('bundle.b107.js')) throw new Error('root page bundle ref');
if (readFileSync('../index.html', 'utf8').includes('k4dc15ee')) throw new Error('root page still gated');
if (!readFileSync('index.html', 'utf8').includes('k4dc15ee')) throw new Error('dev page lost its gate');
console.log('pages ok: dev + public generated from public/index.html');
// 4) تحقق: الهوكس موجودة في البيلد نفسه — مفيش بيلد يطلع من غيرها
const btxt = readFileSync(`${out}/bundle.b107.js`, 'utf8');
for (const hk of ['__qa', '__ct4', 'boardTest']) if (!btxt.includes(hk)) throw new Error('QA hook missing in bundle: ' + hk);
console.log('hooks ok: __qa + __ct4 + boardTest in bundle');
