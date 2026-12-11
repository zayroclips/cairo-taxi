// تحميل فيزيا Rapier من ملف wasm منفصل بدل النسخة الـcompat اللي شايلة الـwasm
// جوّه الـJS كـbase64 (1.92 مليون حرف = ~42% من الباندل). الملف المنفصل بيتحمّل
// بالتوازي، بيتكاش لوحده، وبيتجمّع وهو بينزل (streaming) بدل ما يستنى الـdecode.
import wasmUrl from '@dimforge/rapier3d/rapier_wasm3d_bg.wasm';
import * as bg from '@dimforge/rapier3d/rapier_wasm3d_bg.js';

let started = null;
export function initRapierWasm(url) {
  if (started) return started;
  started = (async () => {
    const src = url || wasmUrl;
    const res = await fetch(src);
    if (!res.ok) throw new Error('rapier wasm ' + res.status + ' ' + src);
    const imports = { './rapier_wasm3d_bg.js': bg, './rapier_wasm3d.js': bg };
    let inst = null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (typeof WebAssembly.instantiateStreaming === 'function' && ct.indexOf('wasm') >= 0) {
      try { inst = (await WebAssembly.instantiateStreaming(res.clone(), imports)).instance; } catch (e) { inst = null; }
    }
    if (!inst) {
      const buf = await res.arrayBuffer();
      inst = (await WebAssembly.instantiate(buf, imports)).instance;
    }
    bg.__wbg_set_wasm(inst.exports);
    if (typeof inst.exports.__wbindgen_start === 'function') inst.exports.__wbindgen_start();
    return { bytes: inst.exports.memory ? inst.exports.memory.buffer.byteLength : 0 };
  })();
  return started;
}
