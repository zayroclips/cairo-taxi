#!/bin/sh
# pathguard-live.sh — prove the live 4.0 page actually serves the newest build.
#
# The old check only proved a bundle URL returned 200, which is true even when the
# live index.html still points at an older bundle. This compares names instead:
# the bundle the live page asks for must equal the bundle the repo's index.html asks for.
#
# usage: sh tools/pathguard-live.sh [max_attempts]
#   TOK_FILE=/path/to/token  -> enables POST /pages/builds rebuilds between attempts
#
# exit 0 = live matches repo, exit 1 = still mismatched, exit 2 = repo/usage problem.

set -u

REPO_DIR=$(cd "$(dirname "$0")/.." && pwd) || exit 2
cd "$REPO_DIR" || exit 2

MAX=${1:-3}
SITE=https://zayroclips.github.io/cairo-taxi/cairo-taxi-4/
API=https://api.github.com/repos/zayroclips/cairo-taxi/pages/builds
TOK_FILE=${TOK_FILE:-}

want=$(grep -o 'bundle\.[A-Za-z0-9._-]*\.js' cairo-taxi-4/index.html 2>/dev/null | head -1)
if [ -z "$want" ]; then
  echo "FAIL: no bundle reference found in cairo-taxi-4/index.html"
  exit 2
fi

i=0
while [ "$i" -lt "$MAX" ]; do
  i=$((i + 1))
  live_html=$(curl -s "$SITE?cb=$$-$i")
  got=$(printf '%s' "$live_html" | grep -o 'bundle\.[A-Za-z0-9._-]*\.js' | head -1)

  if [ "$got" = "$want" ]; then
    code=$(curl -s -o /dev/null -w '%{http_code}' "$SITE$want")
    if [ "$code" = "200" ]; then
      echo "LIVE OK: live index.html -> $want (bundle http $code), attempt $i"
      exit 0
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

echo "FAIL: live bundle did not match repo after $MAX attempts (want $want, live $got)"
exit 1
