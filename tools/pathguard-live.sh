#!/bin/sh
# pathguard-live.sh — prove the live site serves the newest build after a publish.
#
# The old check only proved a bundle URL returned 200, which stays true even when the
# live index.html still points at an older bundle. This compares names instead.
#
# Layout after the authorized publish:
#   /cairo-taxi/      4.0 at the site root, no ?k= gate
#   /cairo-taxi/v3/   3.1.0 preserved, must stay on build 9be610e
#
# usage: sh tools/pathguard-live.sh [max_attempts]
#   TOK_FILE=/path/to/token  -> enables POST /pages/builds rebuilds between attempts
#
# exit 0 = both live sites match the repo, exit 1 = mismatch, exit 2 = repo/usage problem.

set -u

REPO_DIR=$(cd "$(dirname "$0")/.." && pwd) || exit 2
cd "$REPO_DIR" || exit 2

MAX=${1:-3}
ROOT_SITE=https://zayroclips.github.io/cairo-taxi/
V3_SITE=https://zayroclips.github.io/cairo-taxi/v3/
API=https://api.github.com/repos/zayroclips/cairo-taxi/pages/builds
TOK_FILE=${TOK_FILE:-}

# Compare against origin/main, not the local working tree: a checkout that is a few
# commits behind would otherwise look like a stale live site.
want=$(git show origin/main:index.html 2>/dev/null | grep -o 'bundle\.[A-Za-z0-9._-]*\.js' | head -1)
if [ -z "$want" ]; then
  want=$(grep -o 'bundle\.[A-Za-z0-9._-]*\.js' index.html 2>/dev/null | head -1)
fi
if [ -z "$want" ]; then
  echo "FAIL: no bundle reference found in origin/main:index.html"
  exit 2
fi

i=0
got=""
while [ "$i" -lt "$MAX" ]; do
  i=$((i + 1))
  live_html=$(curl -s "$ROOT_SITE?cb=$$-$i")
  got=$(printf '%s' "$live_html" | grep -o 'bundle\.[A-Za-z0-9._-]*\.js' | head -1)

  if [ "$got" = "$want" ]; then
    code=$(curl -s -o /dev/null -w '%{http_code}' "$ROOT_SITE$want")
    if [ "$code" = "200" ]; then
      echo "ROOT OK: live index.html -> $want (bundle http $code), attempt $i"
      break
    fi
    echo "MISMATCH attempt $i: live page points at $want but that bundle returns $code"
  else
    echo "MISMATCH attempt $i: live=$got repo=$want"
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

if [ "$got" != "$want" ]; then
  echo "FAIL: live root bundle did not match repo after $MAX attempts (want $want, live $got)"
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
