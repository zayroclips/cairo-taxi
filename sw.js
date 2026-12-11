/* عامل خدمة Cairo Taxi 4.0 — الهدف: اللينك الثابت يفتح أحدث بيلد دايمًا.
   - الصفحة نفسها (navigation) بتتجاب من الشبكة الأول (network-first) ومتخزّنش في كاش.
   - ملفات البيلد (bundle.bNN.js) أسماءها متغيّرة، فبتتخزن للأبد في كاش نسخة معيّنة.
   - كل بيلد بيغيّر V، والتفعيل بيمسح أي كاش قديم + clients.claim + skipWaiting. */
'use strict';
const V = 'ct4-b172';
const CACHE = V;
const SHELL = ['./', './index.html'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    try { const c = await caches.open(CACHE); await c.addAll(SHELL); } catch (err) {}
    try { await self.skipWaiting(); } catch (err) {}
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    try {
      /* بنمسح كاشات اللعبة القديمة بس. على نفس الدومين فيه موقع تاني (zayro-clips)
         عنده كاشاته — مسحها كان بيضيّع كاش الموقع التاني، والموقع التاني بيمسح كاشاتنا.
         كل واحد يمسك حاجته: احنا بنمسح اللي بيبدأ بـct4- وبس. */
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n !== CACHE && n.indexOf('ct4-') === 0).map((n) => caches.delete(n)));
    } catch (err) {}
    try { await self.clients.claim(); } catch (err) {}
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // version.json عمره ما يتخزن: هو اللي بيقول للصفحة إن فيه بيلد أحدث
  if (url.pathname.endsWith('version.json')) {
    e.respondWith(fetch(req, { cache: 'no-store' }).catch(() => new Response('{}', { headers: { 'Content-Type': 'application/json' } })));
    return;
  }
  // التنقل (فتح الصفحة): الشبكة الأول، وكاش كخطة بديلة لو مفيش نت
  if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('index.html')) {
    e.respondWith((async () => {
      try {
        const fresh = await Promise.race([
          fetch(new Request(req.url, { cache: 'no-store', credentials: 'same-origin' })),
          new Promise((_, rej) => setTimeout(() => rej(new Error('sw-nav-timeout')), 12000))
        ]);
        const c = await caches.open(CACHE);
        try { await c.put('./index.html', fresh.clone()); } catch (err) {}
        return fresh;
      } catch (err) {
        const c = await caches.open(CACHE);
        const hit = (await c.match('./index.html')) || (await c.match('./'));
        if (hit) return hit;
        throw err;
      }
    })());
    return;
  }
  // ملفات البيلد والأصول: من الكاش لو موجودة (أسماؤها متغيّرة فمفيش خطر نسخة قديمة)
  e.respondWith((async () => {
    /* أي حاجة في طبقة الكاش (فتح كاش وقت ما بيمسح، أو تعليق) ماينفعش توقف الرد:
       بنلفها كلها في مسابقة مع مؤقت، ولو المؤقت كسب بنروح على الشبكة على طول. */
    const work = (async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req);
    if (hit) return hit;
    /* fetch(req) على الطلب المستولّى نفسه خطر: الصفحة بتعمل preload لنفس الباندل
       قبل ما تعمل script، ولو الاتنين عدّوا على الـworker ممكن المتصفح يدمج طلبنا
       مع الطلب المعلّق اللي إحنا المفروض نرد عليه، فالطلب يفضل معلّق للأبد.
       فبنعمل طلب جديد مستقل بمود كاش مختلف، وبنسابقه بمؤقت يفشل بدل ما يعلّق. */
    const res = await Promise.race([
      fetch(new Request(req.url, { cache: 'reload', credentials: 'same-origin' })),
      new Promise((_, rej) => setTimeout(() => rej(new Error('sw-fetch-timeout')), 10000))
    ]);
    try { if (res.ok) c.put(req, res.clone()); } catch (err) {}
    return res;
    })();
    try {
      return await Promise.race([work, new Promise((_, rej) => setTimeout(() => rej(new Error('sw-guard')), 12000))]);
    } catch (err) {
      /* خطة بديلة: الشبكة من غير أي كاش */
      try { return await fetch(new Request(req.url, { cache: 'no-store', credentials: 'same-origin' })); }
      catch (e2) { return Response.error(); }
    }
  })());
});
