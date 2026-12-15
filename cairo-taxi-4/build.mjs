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
const templateTokens = ['__CT4_BUILD__', '__CT4_PROD_BYTES__', '__CT4_QA_BYTES__', '__CT4_RAPIER_WASM__'];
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

const page = templateTokens.reduce((html, token, i) => substitute(html, token, [tag, prodBytes, qaBytes, wasm][i]), htmlTemplate);
writeFileSync(join(out, 'index.html'), page.replace('<html', '<html data-build="' + tag + '"'));
writeFileSync(join(out, 'version.json'), JSON.stringify({ build: tag, at: new Date().toISOString() }));
console.log(`Built ${tag} in dist/local/ (${prodBytes} bytes production, ${qaBytes} bytes QA). Deployed files unchanged.`);
