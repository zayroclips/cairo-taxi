# النشر والاسترجاع (Cairo Taxi)

## مصدر اللايف
GitHub Pages بيخدم من **جذر فرع `main`** (`source: {branch: main, path: /}`, `build_type: legacy`).
الرابط: https://zayroclips.github.io/cairo-taxi/

المسار `/cairo-taxi/` في الرابط هو اسم الريبو، مش مجلد في الشجرة.
مجلد `cairo-taxi-4/` **مش** بيتخدم على اللايف.

## الملفات اللي اللايف بيعتمد عليها (في الجذر)
- `index.html` — الشاشة الأولى + تحميل الباندل. فيه `bundleSizes` بأحجام البيلد الحالي، فلازم يتحدّث مع كل بيلد.
- `version.json` — البيلد الحالي (`{"build":"bNNN","at":"..."}`). ده اللي بيتقرأ عشان يحدد الباندل.
- `bundle.<tag>.js` و`bundle.<tag>.qa.js` — الباندلين (إنتاج + QA).
- `assets/` (فيه `env/` و`fonts/`)، `apple-touch-icon.png`، `.nojekyll`.

باندلات الإصدارات القديمة (`bundle.b147.js` … ) تاريخ بس، اللايف مش بيحمّلها.

## إزاي البيلد بيتولّد
1. الكود المصدري كله في `cairo-taxi-4/` (و`src/main.js` فيه `BUILD` = رقم البيلد، وهو المصدر الوحيد للحقيقة).
2. `cd cairo-taxi-4 && node build.mjs` → يكتب في `cairo-taxi-4/dist/local/`: `bundle.<tag>.js`, `bundle.<tag>.qa.js`, `index.html` (بأحجام البيلد الجديد), `version.json`.
3. النشر = نسخ الأربعة دول من `dist/local/` لجذر الريبو، كوميت، دفع على `main`.
4. التأكيد: قراءة `https://zayroclips.github.io/cairo-taxi/version.json?t=<rand>` لحد ما يطلع التاج الجديد، ومقارنة الباندل اللايف بالملف المدفوع بالبايت (`cmp`). Pages بيتأخر من دقيقة لست دقايق.

## الاسترجاع لو اللايف وقع
آخر نسخة معروفة كويسة: **b280** = كوميت `33194c9`.
```
git checkout 33194c9 -- index.html version.json bundle.b280.js bundle.b280.qa.js
git commit -m "Restore b280"
git push origin HEAD:main
```
مهم: `version.json` و`index.html` لازم يترجعوا مع الباندل، لأن `index.html` فيه أحجام b280. رجوع الباندل لوحده هيخلّي الشاشة الأولى ترفض التحميل.
نسخة أقدم تتبعت بنفس الطريقة من الكوميت بتاعها.

## ملاحظات
- `cairo-taxi-4/version.json` و`cairo-taxi-4/dist/version.json` ملفات بيلد محلية قديمة (b263 وb247)، مش بتتخدم ومش مؤشر على اللايف.
- أي دفع على `main` بيشغّل بناء Pages جديد؛ بيلد جديد بيلغي اللي قبله في الطابور.
