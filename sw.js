/* عامل الخدمة القديم بتاع 3.1.0 (اتنقل على /v3/). ده بيمسح الكاش القديم
   وبيسجّل خروجه، عشان اللي زاره قبل كده ما يفضلش شايف نسخة قديمة من الصفحة. */
'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
    } catch (e) {}
    try { await self.registration.unregister(); } catch (e) {}
  })());
});
