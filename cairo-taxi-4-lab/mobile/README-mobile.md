# طبقة الموبايل — Cairo Taxi 4.0

ثلاث ملفات مستقلة عن المحرك. تشتغل مع Babylon أو أي محرك تاني، وملهاش أي اعتماد خارجي.

```
mobile/controls.js   تحكم لمس كامل (توجيه، بنزين، فرامل، فرامل يد، كاميرا)
mobile/quality.js    مستويات جودة low/medium/high + نزول تلقائي للأجهزة الضعيفة
mobile/hud.css       تخطيط 390 طولي، RTL، safe-area، مفيش تداخل
```

`index.html` مشهد تجريبي بسيط بيستخدم التلاتة — بيتفتح على طول عشان تشوف وتختبر من غير المحرك.

## التشغيل

```
cd cairo-taxi-4 && python3 -m http.server 8810
# افتح http://localhost:8810/index.html
# ?diag=1  يشغّل شريط fps/جودة
```

## 1) التحكم — `CT4.controls`

```js
CT4.controls.mount(document.getElementById('pad'));   // مرة واحدة
// كل فريم:
const s = CT4.controls.update(dt);
// s = { steer, gas, brake, handbrake, cameraTap, anyTouch }
```

| الحقل | المدى | المعنى |
|---|---|---|
| `steer` | -1 … 1 | ناعم (مش قفزة): +1 شمال، -1 يمين. بيرجع للصفر لوحده عند الرفع |
| `gas` | 0 / 1 | بنزين مضغوط |
| `brake` | 0 / 1 | فرامل |
| `handbrake` | 0 / 1 | فرامل يد |
| `cameraTap` | 0 / 1 | نبضة — اقراها بـ`CT4.controls.consumeCameraTap()` عشان تتصفّر |

الأزرار لازم تكون بالشكل ده:

```html
<div id="pad">
  <div class="tb" data-ctl="left"></div>
  <div class="tb" data-ctl="right"></div>
  <div class="tb" data-ctl="gas"></div>
  <div class="tb" data-ctl="brake"></div>
  <div class="tb small" data-ctl="hand"></div>
  <div class="tb small" data-ctl="camera"></div>
</div>
```

مش لازم تستخدم الـCSS بتاعي — `controls.js` بيلف على `[data-ctl]` أيًا كان شكلها.

**اللي بيتعامل معاه:** تعدد أصابع (بنزين + توجيه مع بعض)، `setPointerCapture`، سحب الصباع بره الزرار بيفضل ماسك، ولو الرفع ضاع (المتصفح قطع الحدث) الزرار بيتفك من شبكة أمان على `window` + `touchend` + `blur` + `visibilitychange`. مفيش أي اعتماد على hover أو mouse.

## 2) الجودة — `CT4.quality`

```js
CT4.quality.init({
  onApply: (level, preset, why) => {
    // level: 'low' | 'medium' | 'high'
    // preset: { pixelRatio, shadows, shadowMap, drawDistance, particles, anisotropy, postFX, msaa, agents, lodBias }
    // طبّق على المحرك: pixelRatio للكانفس، shadows/shadowMap، drawDistance، عدد المشاة والعربيات
  }
});
// كل فريم:
CT4.quality.sample(dt * 1000);
```

- الافتراضي بيتحدد من الجهاز (`pointer:coarse`، عدد الأنوية، الذاكرة).
- **نزول تلقائي**: متوسط الفريم > 22 م.ث لمدة 2.5 ث → مستوى أقل.
- **طلوع تلقائي**: متوسط < 12 م.ث لمدة 9 ث → مستوى أعلى (لحد `maxAuto`).
- اختيار المستخدم `CT4.quality.set('high', { pin: true })` بيمنع الطلوع/النزول التلقائي وبيتحفظ في `localStorage`.
- `CT4.quality.stats()` بيرجّع `{ level, pinned, changes, avg }` — اربطه بشريط التشخيص.

## 3) التخطيط — `hud.css`

- `#pad` بـ`direction: ltr` عن قصد: التوجيه شمال الشاشة والبدالات يمين، ومابيتقلبش مع RTL.
- الـHUD بيفضل RTL.
- `env(safe-area-inset-*)` على كل حرف، و`viewport-fit=cover` في الـmeta.
- كل هدف لمس ≥ 52px (المقاس على 390×844: 64px، والبنزين 64×99).
- مفيش أي عنصرين متداخلين — فيه اختبار بيثبت ده.

## الاختبار

```
node test/mobile-test.js        # محتاج سيرفر على 8810
```

بيتحقق من: تداخل صفر بين كل الأزرار والـHUD، صغر الأهداف، خروج أي عنصر بره الشاشة، كل زرار بيسجل ضغطته وفكه، تعدد الأصابع، والسحب بره الزرار. وبيكتب لقطتين في `shots/`.
