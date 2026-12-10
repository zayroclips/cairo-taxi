#!/bin/sh
# pathguard-live.sh — prove the live site serves the newest build after a publish.
#
# Since b108 the page no longer hardcodes a <script src="bundle.bNN.js">: index.html
# loads `bundle.<B>.js` from a `var B` and a version.json version guard, so the bundle
# name is compared through version.json and index.html instead of a script tag.
#
# Layout after the authorized publish:
#   /cairo-taxi/      4.0 at the site root, no ?k= gate
#   /cairo-taxi/v3/   3.1.0 preserved, must stay on build 9be610e
#
# usage: sh tools/pathguard-live.sh [max_attempts]
#   TOK_FILE=/path/to/token  -> enables POST /pages/builds rebuilds between attempts
#
# exit 0 = live matches origin/main, exit 1 = mismatch, exit 2 = repo/usage problem.

set -u

REPO_DIR=$(cd "$(dirname "$0")/.." && pwd) || exit 2
cd "$REPO_DIR" || exit 2

MAX=${1:-3}
ROOT_SITE=https://zayroclips.github.io/cairo-taxi/
V3_SITE=https://zayroclips.github.io/cairo-taxi/v3/
API=https://api.github.com/repos/zayroclips/cairo-taxi/pages/builds
TOK_FILE=${TOK_FILE:-}

# What origin/main says the live build should be.
want=$(git show origin/main:version.json 2>/dev/null | sed -n 's/.*"build":"\([^"]*\)".*/\1/p')
if [ -z "$want" ]; then
  want=$(git show origin/main:index.html 2>/dev/null | sed -n "s/.*var B = '\([^']*\)'.*/\1/p" | head -1)
fi
if [ -z "$want" ]; then
  echo "FAIL: cannot read the build id from origin/main (version.json / index.html)"
  exit 2
fi

i=0
live_build=""
live_B=""
while [ "$i" -lt "$MAX" ]; do
  i=$((i + 1))
  live_build=$(curl -s "$ROOT_SITE""version.json?t=$$-$i" | sed -n 's/.*"build":"\([^"]*\)".*/\1/p')
  live_B=$(curl -s "$ROOT_SITE?cb=$$-$i" | sed -n "s/.*var B = '\([^']*\)'.*/\1/p" | head -1)

  if [ "$live_build" = "$want" ] && [ "$live_B" = "$want" ]; then
    code=$(curl -s -o /dev/null -w '%{http_code}' "$ROOT_SITE""bundle.$want.js")
    if [ "$code" = "200" ]; then
      echo "ROOT OK: live version.json and index.html both say $want (bundle http $code), attempt $i"
      break
    fi
    echo "MISMATCH attempt $i: page says $want but bundle.$want.js returns $code"
  else
    echo "MISMATCH attempt $i: live version.json=$live_build index.html B=$live_B repo=$want"
  fi

  if [ "$i" -lt "$MAX" ]; then
    if [ -n "$TOK_FILE" ] && [ -r "$TOK_FILE" ]; then
      echo "requesting Pages rebuild..."
      curl -s -X POST -H "Authorization: token $(cat "$TOK_FILE")" \
        -H "Accept: application/vnd.github+json" "$API" -d '{}' >/dev/null
      sleep 45
    else
      echo "no TOK_FILE, waiting 30s before recheck"
      sleep 30
    fi
  fi
done

if [ "$live_build" != "$want" ] || [ "$live_B" != "$want" ]; then
  echo "FAIL: live root did not reach $want after $MAX attempts (version.json=$live_build, index B=$live_B)"
  exit 1
fi

# 3.1.0 must still be reachable and unchanged.
v3_code=$(curl -s -o /dev/null -w '%{http_code}' "$V3_SITE?cb=$$")
v3_build=$(curl -s "$V3_SITE"js/config.js | grep -o "build: *'[^']*'" | head -1)
echo "V3: /cairo-taxi/v3/ http $v3_code, $v3_build"
case "$v3_build" in
  *9be610e*) ;;
  *) echo "FAIL: 3.1.0 build is no longer 9be610e"; exit 1 ;;
esac
if [ "$v3_code" != "200" ]; then
  echo "FAIL: /cairo-taxi/v3/ returned $v3_code"
  exit 1
fi

echo "LIVE OK: 4.0 at root on $want, 3.1.0 at /v3/ on 9be610e"
exit 0
