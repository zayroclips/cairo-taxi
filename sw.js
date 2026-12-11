/* عامل خدمة Cairo Taxi 4.0 — نسخة بتفصل نفسها.
   السبب: النسخة القديمة كانت بتعترض كل طلب (fetch handler)، ولما اعتراضها اتعلّق
   الصفحة وقفت على شاشة التحميل من غير أي طلب فرعي، والتعافي نفسه اتعلّق معاها.
   الخطة: الـoffline fallback مش مستاهل المخاطرة دي. الملف ده بيمسح كاشات اللعبة
   وبيفصل نفسه من غير أي fetch handler، فتحديث الـservice worker (اللي مش بيعدي
   على الـhandler بتاعه) بينزل ويتفعّل ويشيل الاعتراض من أي بروفايل عنده النسخة القديمة.
   مفيش اعتراض، مفيش fallback، واللعبة بتحمّل من الشبكة على طول. */
'use strict';
<<<<<<< Updated upstream
=======
const V = 'ct4-b180';
const CACHE = V;
const SHELL = ['./', './index.html'];
>>>>>>> Stashed changes

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    try { await self.skipWaiting(); } catch (err) {}
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    /* كاشات اللعبة القديمة بس — كاشات الموقع التاني على نفس الدومين مش بتتلمس */
    try {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.indexOf('ct4-') === 0).map((n) => caches.delete(n)));
    } catch (err) {}
    try { await self.clients.claim(); } catch (err) {}
    /* الأهم: نفصل نفسنا. مفيش اعتراض تاني لأي طلب. */
    try { await self.registration.unregister(); } catch (err) {}
  })());
});
