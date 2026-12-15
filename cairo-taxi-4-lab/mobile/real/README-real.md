# توصيل طبقة الموبايل بالمحرك الحقيقي (4.0 — build b1)

الصفحة اللي هنا هي اللعبة الحقيقية (`bundle.b1.js` من `cairo-taxi-4/`) + طبقة التحكم بتاعتنا فوقها.
الهدف: إثبات إن الطبقة شغالة جوه اللعبة نفسها على 390×844، مش على مشهد تجريبي.

## الملفات

| ملف | إيه هو |
|---|---|
| `index.html` | نسخة من `cairo-taxi-4/index.html` + `<base href="../../../cairo-taxi-4/">` + لوحة `#pad` + تحميل `controls.js` و`quality.js` و`adapter.js` |
| `pad.css` | قواعد `#pad` و`.tb` من `hud.css` (من غير قواعد `#hud`/`#app` بتاعة المشهد التجريبي) + إخفاء `#controls` الأصلية + رفع `#speedo` فوق اللوحة |
| `adapter.js` | الحاجة الوحيدة اللي تعرف عن المحرك: تحوّل `CT4.controls.state` لمدخلات المحرك، والكاميرا، والجودة |
| `test-real.js` | اختبار آلي: هندسة اللوحة، تداخل مع HUD المحرك، لمس حقيقي عبر CDP، لقطات |

## إزاي تشغّلها محليًا

```bash
cd <repo-root>/..            # المجلد اللي فوق cairo-taxi
python3 -m http.server 8830
# http://127.0.0.1:8830/cairo-taxi/cairo-taxi-4-lab/mobile/real/
```

على النت: <https://zayroclips.github.io/cairo-taxi/cairo-taxi-4-lab/mobile/real/>

## التركيب في الـbuild الرسمي (4 سطور + CSS)

1. في `cairo-taxi-4/index.html` بعد `<script src="bundle.b1.js"></script>`:

```html
<link rel="stylesheet" href="../cairo-taxi-4-lab/mobile/real/pad.css">
<script src="../cairo-taxi-4-lab/mobile/controls.js"></script>
<script src="../cairo-taxi-4-lab/mobile/quality.js"></script>
<script src="../cairo-taxi-4-lab/mobile/real/adapter.js"></script>
```

2. انقل بلوك `#pad` (الست أزرار) من `index.html` هنا وحطه جوه `#hud` قبل `</div>` الأخير.
3. سيب `#controls` الأصلية مكانها — الطبقة بتوصلها؛ `pad.css` بيخفيها بصريًا (`display:none`).

## التحسين المستحسن: توجيه تناظري بدل الرقمي

`adapter.js` بيضغط أزرار المحرك الأصلية، ومدخلات المحرك في b1 رقمية (`left/right = 0/1`)،
فالتوجيه بيتحول عند عتبة 0.28. لو عايزين توجيه تناظري زي الإصبع بالظبط، التعديل في المحرك
سطرين في `src/main.js` (مش في ملفاتنا):

```js
// جوه loop() قبل readInput()
if (window.CT4 && window.CT4.controls) {
  const s = window.CT4.controls.state;
  input.touch.gas = s.gas; input.touch.brake = s.brake;
  input.touch.left = Math.max(0, s.steer); input.touch.right = Math.max(0, -s.steer);
  input.touch.hand = s.handbrake;
}
```

وبعدها `adapter.js` مش محتاج يبعت pointer events خالص (سيب `window.CT4` زي ما هي).

## القياسات (390×844، DPR 2، لمس حقيقي CDP — على اللعبة الحقيقية)

| حاجة | نتيجة |
|---|---|
| تداخل بين أي زر والـHUD بتاع المحرك | 0 |
| أزرار أصغر من 52px | 0 |
| حاجة خارج الشاشة | 0 |
| المسافة بين الفرامل والبنزين | 26px |
| بنزين 6 ثواني | 0.6 → 10.3 كم/س، العربية اتحركت z 62.0 → 63.5 |
| بنزين + شمال 4 ثواني | 15.6 كم/س، الاتجاه اتغيّر 0.33 راديان (~19°)، multi-touch شغال (gas=1, steer=1) |
| رفع الصوابع | كل الحالات رجعت 0، أزرار المحرك اتفكت |
| فرامل 3 ثواني | 15.2 → 5.3 كم/س |
| فرامل يد 2 ثانية | → 0.14 كم/س |
| زرار الكاميرا (ضغطتين) | 3 كاميرات مختلفة (مواضع مختلفة فعلًا) |
| الجودة: low/medium/high | المحرك بقى mobile/medium/high — الـfallback التلقائي نزّل من medium لـlow لوحده على الريندرر البطيء |

`fps` في الاختبار ده 3.5 لأن الكروم هنا بيرندر بـSwiftShader (سوفتوير) — مش مقياس لأداء التليفون.

## ترقية المحرك (b1 → b2 → …)

الصفحة مش مربوطة باسم bundle ثابت: بتقرا `index.html` بتاع `cairo-taxi-4/` وبتجيب اسم
الـbundle الحالي منه، فترقية المحرك مش بتكسر التوصيل. لو المحرك غيّر أسماء الأزرار أو شكل
`window.__ct4`، ساعتها `adapter.js` هو الملف الوحيد اللي بيتعدل.

## قفل مرحلة التطوير (`?k=`)

الصفحة دي بتفتح اللعبة بكود بس، زي النسخة الرئيسية بالظبط:

- من غير `?k=<الكود>`: صفحة «قيد التطوير» وبس. **الـbundle مابيتطلبش خالص** (مفيش أي طلب لـ`bundle.*.js`).
- بـ`?k=`: بتحمّل الـbundle الحالي + ملفات الطبقة.

الكود محفوظ في ثابت `KEY` جوه السكريبت في `index.html`، ولسه هو نفسه بتاع `cairo-taxi-4/index.html`.
ده قفل شكلي: أي حد يقرا الـsource هيلاقي الكود، وملفات `bundle.bN.js` نفسها مفتوحة لأي حد يعرف اسمها.
قفل حقيقي محتاج المصادقة تبقى على مستوى الاستضافة (هوست خاص / Cloudflare Access) مش GitHub Pages.
