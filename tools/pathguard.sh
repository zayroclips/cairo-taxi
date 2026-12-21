#!/bin/sh
# Guard: every commit after the baseline may only touch these zones.
#   cairo-taxi-4/            the 4.0 game source (the 4.0 agent owns it)
#   cairo-taxi-4-lab/        team labs
#   tools/pathguard*         this guard, its baseline and the live check
#   v3/                      the preserved 3.1.0 tree
#   assets/                  shared publish assets (env map, fonts)
#   root publish files       index.html, sw.js, favicon.ico, apple-touch-icon.png,
#                            bundle.bNN.js, *.woff2, environmentSpecular.env,
#                            *.wasm (physics engine, loaded by relative name next to the page)
#
# The publish layout (4.0 at the site root, 3.1.0 under v3/) is authorized by main.
# Anything else is a violation: report the exact paths, do not bump the baseline.
#
# Usage: sh tools/pathguard.sh            (checks baseline..HEAD)
#        sh tools/pathguard.sh <since>    (checks <since>..HEAD)
set -e
cd "$(dirname "$0")/.."
BASE=$(cat tools/pathguard.baseline 2>/dev/null || echo "")
SINCE=${1:-$BASE}
[ -z "$SINCE" ] && { echo "STOP: مفيش baseline (tools/pathguard.baseline) — من غير baseline مفيش مقارنة، ومش هقول OK"; exit 2; }
# الحراس بيقارن من baseline. لو الـbaseline مش موجود في الريبو (نسخة سطحية أو كوميت
# متمسوح)، git diff بيفشل وبيطلع فاضي — والحارس كان بيقول OK وهو مش قادر يقرا حاجة.
# «أخضر لأني مش عارف» أسوأ من أحمر: بيخلي اللي بيقرا يعدّي.
git rev-parse --verify --quiet "$SINCE^{commit}" >/dev/null 2>&1 || {
  echo "STOP: الـbaseline $SINCE مش موجود في الريبو — الفحص مش قادر يقارن، فمش هقول OK"; exit 2; }
# توسيع مقصود (٢١/١٢) — أربعة أنماط وبس: *.md, .gitignore, og-image.jpg, index.dev-placeholder.html
# دخلوا مع صلح الـbaseline في e1cd548، والكوميت ده بيثبتهم كتوسيع متعمّد مش سهو.
# ليه: أي حد يعدّل README كان بيوقف الحراسة، والإنذار الكذّاب بيتقفل ويتجاهل — وده أسوأ من مفيش حراسة.
# أي نمط خامس = موافقة صريحة الأول.
ALLOW='^(cairo-taxi-4/|cairo-taxi-4-lab/|tools/pathguard|v3/|assets/)'
ALLOW_ROOT='^(version\.json|index\.html|sw\.js|favicon\.ico|apple-touch-icon\.png|bundle\.[A-Za-z0-9._-]*\.js|[A-Za-z0-9._-]*\.woff2|environmentSpecular\.env|[A-Za-z0-9._-]*\.wasm|[A-Za-z0-9._-]*\.md|\.gitignore|og-image\.jpg|index\.dev-placeholder\.html)$'
CHANGED=$(git diff --name-only "$SINCE"..HEAD) || { echo "STOP: git diff فشل بين $SINCE و HEAD — مش هقول OK"; exit 2; }
BAD=$(printf '%s\n' "$CHANGED" | grep -Ev "$ALLOW" | grep -Ev "$ALLOW_ROOT" || true)
if [ -n "$BAD" ]; then
  echo "VIOLATION — paths outside the allowed zones changed since $SINCE:"
  echo "$BAD"
  exit 1
fi
echo "OK — only allowed zones changed since $SINCE ($(git rev-list --count "$SINCE"..HEAD) commits)"
