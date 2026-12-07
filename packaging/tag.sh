#!/bin/sh
# Stamps the build id into js/config.js from git. Never edit the value by hand.
# The id is the short sha of the commit whose code this is (plus -dirty when the
# tree has uncommitted changes), so a screenshot names the exact code it runs.
set -e
cd "$(dirname "$0")/.."
sha=$(git rev-parse --short HEAD)
if [ -n "$(git status --porcelain -- js css index.html libs 2>/dev/null)" ]; then sha="$sha-dirty"; fi
python3 - "$sha" <<'PY'
import re, sys
sha = sys.argv[1]
p = 'js/config.js'
s = open(p, encoding='utf-8').read()
s2 = re.sub(r"build: '[^']*'", "build: '%s'" % sha, s, count=1)
if s2 == s and ("build: '%s'" % sha) not in s:
    raise SystemExit('tag.sh: no build field in js/config.js')
open(p, 'w', encoding='utf-8').write(s2)
PY
echo "build id: $sha"
