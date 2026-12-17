#!/usr/bin/env bash
# ct4 publish guard — كل نشر بيمر من هنا. لو أي فحص فشل، النشر بيتوقف قبل الـpush.
set -euo pipefail
TAG=${1:?usage: publish.sh bNNN "commit message"}
MSG=${2:?usage: publish.sh bNNN "commit message"}
BUILD=/tmp/ct4-gate/cairo-taxi-4
PUSH=/tmp/ct4-push
URL=https://zayroclips.github.io/cairo-taxi
IDX=$BUILD/dist/local/index.html

stop(){ echo "STOP: $*"; exit 10; }

# ---- 1) قبل الـpush: الباندل والصفحة ----
[ -f "$BUILD/dist/local/bundle.$TAG.js" ] || stop "مفيش bundle.$TAG.js في dist/local"
grep -q "const BUILD = '$TAG'" "$BUILD/src/main.js" || stop "src/main.js لسه مش على $TAG"
SIZE=$(stat -c%s "$IDX")
[ "$SIZE" -ge 50000 ] || stop "index.html اللي هيتنشر $SIZE بايت (<50000) — ده الشِل مش الصفحة المبنية"
grep -q 'bundleSrc' "$IDX" || stop "index.html مفيهوش bundleSrc — مش الصفحة المبنية"
if grep -qE '__CT4_[A-Z_]*__|__PLACEHOLDER__' "$IDX"; then stop "index.html فيه بليس هولدرز ($(grep -oE '__CT4_[A-Z_]*__|__PLACEHOLDER__' "$IDX" | sort -u | tr '\n' ' ')) — ده التمبلت مش الملف المبني"; fi
grep -q "data-build=\"$TAG\"" "$IDX" || stop "index.html مش مبني للـ$TAG"
grep -q "var B = '$TAG'" "$IDX" || stop "index.html مفيهوش var B = '$TAG' — التاج ما اتبدلش وقت البيلد"
echo "PREFLIGHT_OK index=$SIZE bundle=$(stat -c%s "$BUILD/dist/local/bundle.$TAG.js")"

# ---- 2) النسخ ----
cp "$BUILD/dist/local/bundle.$TAG.js" "$BUILD/dist/local/bundle.$TAG.qa.js" "$IDX" "$BUILD/dist/local/version.json" "$PUSH/"
cp -r "$BUILD/src/." "$PUSH/cairo-taxi-4/src/"
cp "$BUILD/public/index.html" "$PUSH/cairo-taxi-4/public/index.html"
# الشِل بيتبدّل لاسم مختلف عشان ماحدش ينسخه بالغلط
[ -f "$BUILD/index.html" ] && mv "$BUILD/index.html" "$BUILD/index.dev.html"
cmp -s "$PUSH/index.html" "$IDX" || stop "index.html في نسخة الـpush مش مطابق للمبني"

# ---- 3) commit + tag + push ----
cd "$PUSH"
git add -A
git -c user.email=362095584+zayroclips@users.noreply.github.com -c user.name=zayroclips commit -qm "$MSG"
git tag -a "$TAG" -m "$MSG"
GIT_ASKPASS=$HOME/ap.sh GIT_TERMINAL_PROMPT=0 git push -q origin HEAD:main "$TAG"
echo "PUSHED $(git rev-parse --short HEAD)"

# ---- 4) بعد الـpush: اللينك الحقيقي ----
for i in $(seq 1 60); do
  V=$(curl -s "$URL/version.json?x=$RANDOM" || true)
  case "$V" in *"\"$TAG\""*) echo "LIVE version.json=$V (${i}x5s)"; break;; esac
  sleep 5
done
case "${V:-}" in *"\"$TAG\""*) ;; *) stop "version.json اللايف لسه مش $TAG — متقولش لايف";; esac
curl -s "$URL/bundle.$TAG.js?x=$RANDOM" -o /tmp/guard-live.js
cmp -s /tmp/guard-live.js "$BUILD/dist/local/bundle.$TAG.js" || stop "الباندل اللايف مش مطابق (sha: $(sha256sum /tmp/guard-live.js | cut -c1-16))"
curl -s "$URL/index.html?x=$RANDOM" -o /tmp/guard-idx.html
cmp -s /tmp/guard-idx.html "$IDX" || stop "index.html اللايف مش مطابق"
node $(dirname "$0")/guard-probe.mjs "$URL/?qa=1" "$TAG" || stop "بروب التحميل فشل — الصفحة مش بتقلع"
echo "PUBLISH_VERIFIED $TAG sha=$(sha256sum /tmp/guard-live.js | cut -c1-16)"
