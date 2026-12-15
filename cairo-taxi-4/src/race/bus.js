/* b408 (خطة كلود — المرحلة 0): ناقل أحداث بسيط للسباق.
   EventTarget موجود في كل المتصفحات المدعومة وفي Node، فمفيش داعي لـ polyfill. */
const target = new EventTarget();

export const bus = {
  on(name, fn) {
    const h = (e) => fn(e.detail);
    target.addEventListener(name, h);
    return () => target.removeEventListener(name, h);
  },
  once(name, fn) {
    const off = bus.on(name, (d) => { off(); fn(d); });
    return off;
  },
  emit(name, detail) {
    try { target.dispatchEvent(new CustomEvent(name, { detail })); } catch (e) { /* حدث من غير تفاصيل */ }
  }
};
