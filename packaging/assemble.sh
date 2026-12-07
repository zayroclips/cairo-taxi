#!/bin/sh
# يبني مجلد مشروع الملف (النسخة المغلّفة من اللعبة) من المستودع نفسه
# usage: sh packaging/assemble.sh [OUT_DIR]
#   OUT_DIR default /downloads/ct/file-proj
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
OUT=${1:-/downloads/ct/file-proj}

# بصمة البناء: لازم تكون sha موجودة وكل ملفات الكود مطابقة لها.
# يعني اللي مكتوب في الركن بيوصف الكود اللي شغال فعلاً، ومستحيل يتداس بإيد.
cd "$ROOT"
BUILD=$(sed -n "s/.*build: '\([^']*\)'.*/\1/p" js/config.js | head -1)
case "$BUILD" in
  ""|dev) echo "assemble: js/config.js has no build id - run sh packaging/tag.sh and commit it"; exit 1;;
esac
git cat-file -e "$BUILD^{commit}" 2>/dev/null || { echo "assemble: build id $BUILD is not a commit in this repo"; exit 1; }
git diff --quiet "$BUILD" -- js css index.html libs ':!js/config.js' || {
  echo "assemble: code differs from build id $BUILD - re-stamp with sh packaging/tag.sh and commit"; exit 1; }

rm -rf "$OUT"
mkdir -p "$OUT/src/game" "$OUT/shots"

# ملفات المشروع اللي مش جزء من اللعبة نفسها (React shell + ستايلات الإطار)
cp -r "$ROOT/packaging/src/." "$OUT/src/"

# اللعبة نفسها: نفس ملفات js اللي بتشتغل على GitHub Pages، من غير أي تعديل
cp "$ROOT"/js/*.js "$OUT/src/game/"
cp -r "$ROOT/js/modules" "$OUT/src/game/"
cp "$ROOT/libs/three.min.js" "$OUT/src/game/three.min.js"

# صور المعاينة
cp "$ROOT"/packaging/shots/*.png "$OUT/shots/"

echo "assembled $OUT from $(cd "$ROOT" && git rev-parse --short HEAD 2>/dev/null || echo unknown)"
echo "next: tools file build --file-id file-01M96W6N3KPTN1V87ZV3TF4SV0 --path $OUT --operation-id <unique>"
echo "then: tools file publish --file-id file-01M96W6N3KPTN1V87ZV3TF4SV0 --generation <current> --revision-id <build revisionId> --operation-id <unique> --preview-images shots/cars-1600.png"
