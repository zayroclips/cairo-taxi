// تحميل فيزيا Rapier من ملف wasm منفصل بدل النسخة الـcompat اللي شايلة الـwasm
// جوّه الـJS كـbase64 (1.92 مليون حرف = ~42% من الباندل). الملف المنفصل بيتحمّل
// بالتوازي، بيتكاش لوحده، وبيتجمّع وهو بينزل (streaming) بدل ما يستنى الـdecode.
import wasmUrl from '@dimforge/rapier3d/rapier_wasm3d_bg.wasm';
import * as bg from '@dimforge/rapier3d/rapier_wasm3d_bg.js';

let started = null;
export function initRapierWasm(url, timeoutMs = 40000) {
  if (started) return started;
  const controller = new AbortController();
  const { signal } = controller;
  let timeout;
  const timedOut = new Promise((_, reject) => {
    timeout = setTimeout(() => {
      controller.abort();
      reject(new Error(`Rapier init timed out after ${timeoutMs} ms`));
    }, timeoutMs);
  });
  const loading = (async () => {
    const src = url || wasmUrl;
    const res = await fetch(src, { signal });
    window.ct4BootPhase?.('wasm-headers', { status: res.status, contentType: res.headers.get('content-type'), contentLength: res.headers.get('content-length'), contentEncoding: res.headers.get('content-encoding') });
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
    if (signal.aborted) throw new Error('Rapier init cancelled');
    bg.__wbg_set_wasm(inst.exports);
    if (typeof inst.exports.__wbindgen_start === 'function') inst.exports.__wbindgen_start();
    const entry = performance.getEntriesByName(new URL(src, location.href).href).at(-1);
    window.ct4BootPhase?.('wasm-loaded', { encodedBytes:entry?.encodedBodySize ?? null, decodedBytes:entry?.decodedBodySize ?? null, responseEndMs:entry ? Math.round(entry.responseEnd) : null });
    return { bytes: inst.exports.memory ? inst.exports.memory.buffer.byteLength : 0 };
  })();
  started = Promise.race([loading, timedOut]).catch(error => {
    started = null;
    throw error;
  }).finally(() => clearTimeout(timeout));
  return started;
}
