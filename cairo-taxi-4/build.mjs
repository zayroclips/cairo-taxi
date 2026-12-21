import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./', import.meta.url));
const out = join(root, 'dist', 'local');
const source = readFileSync(join(root, 'src/main.js'), 'utf8');
const tags = [...source.matchAll(/^\s*const BUILD = '(b[0-9]+)';\s*$/gm)];
if (tags.length !== 1) throw new Error('Expected exactly one BUILD tag in src/main.js');
const [, tag] = tags[0];

const htmlTemplate = readFileSync(join(root, 'public/index.html'), 'utf8');
function substitute(html, token, value) {
  if (html.split(token).length !== 2) throw new Error(`Expected exactly one ${token} in public/index.html`);
  return html.replace(token, String(value));
}
const templateTokens = ['__CT4_BUILD__', '__CT4_PROD_BYTES__', '__CT4_QA_BYTES__', '__CT4_RAPIER_WASM__', '__CT4_MENU_BYTES__'];
for (const token of templateTokens) substitute(htmlTemplate, token, '');

mkdirSync(out, { recursive: true });
const dropWGSL = {
  name: 'drop-wgsl',
  setup(plugin) {
    plugin.onResolve({ filter: /ShadersWGSL/ }, ({ path }) => ({ path, namespace: 'empty-shader' }));
    plugin.onLoad({ filter: /.*/, namespace: 'empty-shader' }, () => ({ contents: 'export {};', loader: 'js' }));
  },
};
const prod = `bundle.${tag}.js`, qaBundle = `bundle.${tag}.qa.js`;
let wasm;
for (const [qa, file] of [[false, prod], [true, qaBundle]]) {
  const result = await build({
    absWorkingDir: root, plugins: [dropWGSL], entryPoints: ['src/main.js'],
    bundle: true, minify: true, format: 'iife', loader: { '.wasm': 'file' },
    target: ['es2020'], outfile: join(out, file), define: { __CT4_QA_BUILD__: String(qa) },
    legalComments: 'none', logLevel: 'warning', metafile: true,
  });
  const names = Object.keys(result.metafile.outputs).filter(path => path.endsWith('.wasm'));
  if (names.length !== 1) throw new Error(`Expected one emitted WASM file for ${file}`);
  const emitted = names[0].split(/[\\/]/).at(-1);
  if (wasm && wasm !== emitted) throw new Error('Production and QA emitted different WASM files');
  wasm = emitted;
}
const prodBytes = statSync(join(out, prod)).size;
const qaBytes = statSync(join(out, qaBundle)).size;
const prodText = readFileSync(join(out, prod), 'utf8');
const qaText = readFileSync(join(out, qaBundle), 'utf8');
if (prodText.includes('__qa') || !qaText.includes('__qa')) throw new Error('QA bundle separation failed');

const assets = join(root, 'public');
for (const file of ['cg.js', 'favicon.ico', 'apple-touch-icon.png']) cpSync(join(assets, file), join(out, file));
for (const file of readdirSync(join(assets, 'assets/fonts'))) cpSync(join(assets, 'assets/fonts', file), join(out, file));
cpSync(join(assets, 'assets/env/environmentSpecular.env'), join(out, 'environmentSpecular.env'));
cpSync(join(assets, 'thumbs'), join(out, 'thumbs'), { recursive: true });
cpSync(join(root, 'models'), join(out, 'models'), { recursive: true });
cpSync(join(root, 'models'), join(out, 'cairo-taxi-4/models'), { recursive: true });

/* b1233: `__CT4_MENU_BYTES__` كان فى القالب ومش بيتستبدل — أى بيلد نضيف بيطلع
   index.html فيه التوكن الخام، فـ`start()` بيرمى ReferenceError واللعبة ما بتقلعش.
   القياس: بيلد نضيف من HEAD ⇒ `__CT4_MENU_BYTES__ is not defined` عند سطر ١٢٢٩. */
let menuBytes = 0;
for (const p of [join(root, `menu.${tag}.js`), join(out, `menu.${tag}.js`)]) {
  try { menuBytes = statSync(p).size; break; } catch (e) {}
}
/* لو منيو البيلد الجديد لسه مااتبناش، بناخد حجم أحدث منيو موجود — الرقم ده بيستخدمه
   محمّل index.html ليتأكد إن التحميل كامل، ولو غلط بيعيد المحاولة للأبد واللعبة ما بتقلعش. */
if (!menuBytes) {
  try {
    const cands = readdirSync(out).filter((f) => /^menu\.b[0-9]+\.js$/.test(f))
      .map((f) => ({ f, t: statSync(join(out, f)).mtimeMs })).sort((a, b) => b.t - a.t);
    if (cands.length) menuBytes = statSync(join(out, cands[0].f)).size;
  } catch (e) {}
}
if (!menuBytes) throw new Error('menu bundle size unknown — build the menu bundle first');
const tokenValues = { __CT4_BUILD__: tag, __CT4_PROD_BYTES__: prodBytes, __CT4_QA_BYTES__: qaBytes, __CT4_RAPIER_WASM__: wasm, __CT4_MENU_BYTES__: menuBytes };
const page = Object.entries(tokenValues).reduce((html, [t, v]) => substitute(html, t, v), htmlTemplate);
writeFileSync(join(out, 'index.html'), page.replace('<html', '<html data-build="' + tag + '"'));
writeFileSync(join(out, 'version.json'), JSON.stringify({ build: tag, at: new Date().toISOString() }));
console.log(`Built ${tag} in dist/local/ (${prodBytes} bytes production, ${qaBytes} bytes QA). Deployed files unchanged.`);
