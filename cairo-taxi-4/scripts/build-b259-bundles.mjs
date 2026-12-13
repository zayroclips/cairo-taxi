import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Bundle only. Do not overwrite checked-in entry pages, versions, or bundles.
const root = fileURLToPath(new URL('../', import.meta.url));
const out = resolve(process.argv[2] || '/tmp/cairo-taxi-b259-rebuild');
mkdirSync(out, { recursive: true });
const dropWGSL = {
  name: 'drop-wgsl',
  setup(plugin) {
    plugin.onResolve({ filter: /ShadersWGSL/ }, a => ({ path: a.path, namespace: 'empty-shader' }));
    plugin.onLoad({ filter: /.*/, namespace: 'empty-shader' }, () => ({ contents: 'export {};', loader: 'js' }));
  },
};
for (const qa of [false, true]) {
  await build({
    absWorkingDir: root,
    plugins: [dropWGSL],
    entryPoints: ['src/main.js'],
    bundle: true,
    minify: true,
    format: 'iife',
    loader: { '.wasm': 'file' },
    target: ['es2020'],
    outfile: `${out}/bundle.b259${qa ? '.qa' : ''}.js`,
    define: { __CT4_QA_BUILD__: String(qa) },
    legalComments: 'none',
    logLevel: 'warning',
  });
}
