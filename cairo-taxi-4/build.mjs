import { build } from 'esbuild';
import { copyFileSync, mkdirSync, rmSync, readdirSync } from 'fs';
const out = 'dist';
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await build({
  entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife',
  target: ['es2020'], outfile: `${out}/bundle.b19.js`, legalComments: 'none', logLevel: 'warning'
});
copyFileSync('public/index.html', `${out}/index.html`);
for (const f of readdirSync('public/assets/fonts')) copyFileSync('public/assets/fonts/' + f, `${out}/${f}`);
copyFileSync('public/assets/env/environmentSpecular.env', `${out}/environmentSpecular.env`);
