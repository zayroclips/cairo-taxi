# Credits — Cairo Taxi 4.0 / تاكسي القاهرة

آخر تحديث: ٢٠ ديسمبر ٢٠٢٦ · قسم الحقوق
الغرض: الملف اللي يتحط في حزمة النشر، ويتقرأ منه بلوك الـCredits في صفحة itch.io و CrazyGames، وسطر الإسناد في شاشة «عن اللعبة».

---

## 1) أصول ثلاثية الأبعاد

**٤٤ ملف GLB في `models/`** — من Mint و tevy، رخصة **CC0 1.0 Universal**.
النسبة غير مطلوبة. المصدر مسجّل ملف بملف في `models/LICENSES.md`.

- Mint — https://mint.gg · «CC0 1.0 Universal · free for commercial use»
- tevy — https://tevy.dev · «CC0 1.0: public domain, free for commercial use, no attribution required»

**١٤ عربية + ٣٨ أصل مدينة + أطلس ١٠٢٤×١٠٢٤** — من إنتاجنا داخل المشروع (كود `car.py` / `vehicles.py`)، ملكية كاملة، صفر أصول مستوردة على الجيومترى والتكسترة.

---

## 2) الخطوط

**Cairo** — Google Fonts.
Copyright 2009 The Cairo Project Authors (https://github.com/Gue3bara/Cairo)
رخصة: **SIL Open Font License, Version 1.1** — النص الكامل في `licenses/OFL-Cairo.txt` **ويجب أن يُشحن مع الحزمة**.
مفيش Reserved Font Name، فالتحويل إلى woff2 لا يحتاج تغيير الاسم.

---

## 3) المحركات والمكتبات

- **Babylon.js** — Apache License 2.0
- **Rapier** — Apache License 2.0

شرطهم الوحيد: نص الترخيص في ملفات الإشعارات. لا شروط على كود اللعبة.

---

## 4) الصوت

**المحرك والكلاكس** — متولّدان بـWebAudio داخل اللعبة، ملكنا، صفر ملفات صوت مستوردة.

**الراديو** — ٦ تسجيلات مصرية من ١٩٠٩–١٩٢٦، كلها في الملك العام، وموثّقة تراك بتراك في `radio/tracks.json` (تاريخ · دليل · رابط المصدر · نص الرخصة).
اتشال منها تراكان لسه محميان في أمريكا: شحادة سعادة (~١٩٢٦، محمي لحد ٢٠٢٧) وأحمد جودت (~١٩٢٨، محمي لحد ٢٠٢٩).
**ملاحظة تشغيلية:** الملك العام مش معناه صفر خطر Content ID — التسجيلات دي متاحة على يوتيوب من أرشيفات، فمطابقة آلية ممكنة. ده خطر إدارة مش خطر حقوق.

---

## 5) بيانات الخريطة

**مفيش ملف بيانات OpenStreetMap في المستودع** (صفر `.osm` / `.geojson` / `.pbf`)، وتخطيط الشوارع مكتوب بالكود في `src/city.js`.

سطر الإسناد اللي في شاشة «عن اللعبة» باقي من نسخة 2.4.0. **إبقاؤه مش مخالفة**، وبيمنع أي سؤال لو الخريطة اتبنت أصلًا على OSM.

لو اتأكد إن الخريطة مبنية على بيانات OSM، السطر المعتمد (دليل OSMF المعتمد ٢٥ يونيو ٢٠٢١):

```
Map data © OpenStreetMap contributors, available under the Open Database License (ODbL).
https://www.openstreetmap.org/copyright
```
```
بيانات الخريطة © مساهمو OpenStreetMap، متاحة تحت رخصة Open Database License (ODbL).
https://www.openstreetmap.org/copyright
```

المكان المقبول: شاشة «عن اللعبة» أو شاشة البداية (الدليل بيسمح صراحة بـ«splash screen or pop-up shown when a user starts the app»). السطر لازم يفضل مقروء — مش وميض ثانية.

---

## 6) بلوك جاهز لصفحة itch.io و CrazyGames

```
Credits

3D assets, textures and audio: created in-house for this project.
Additional 3D models: Mint (mint.gg) and tevy (tevy.dev) — CC0 1.0 Universal.
Font: Cairo — SIL Open Font License 1.1 (full text in licenses/OFL-Cairo.txt).
Engine: Babylon.js (Apache-2.0) · Rapier (Apache-2.0).
All vehicles in this game are fictional. Any resemblance to real vehicles is coincidental.
```

---

## 7) نواقص قبل النشر

- [ ] `licenses/OFL-Cairo.txt` جوه الحزمة — **إجباري بشرط الرخصة**.
- [ ] تأكيد مصدر تكسترة السماء (tevy / Poly Haven = CC0، أي مصدر تاني يحتاج مراجعة).
- [ ] مراجعة `models/LICENSES.md` بعين قبل التوقيع النهائي.
- [ ] أسماء ملفات العربيات تتحوّل لمعرّفات محايدة (`car_01` …) قبل النشر.
