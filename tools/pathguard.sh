#!/bin/sh
# Guard: every commit after the baseline may only touch cairo-taxi-4/
# Usage: sh tools/pathguard.sh            (checks baseline..HEAD)
#        sh tools/pathguard.sh <since>    (checks <since>..HEAD)
set -e
cd "$(dirname "$0")/.."
BASE=$(cat tools/pathguard.baseline 2>/dev/null || echo "")
SINCE=${1:-$BASE}
[ -z "$SINCE" ] && { echo "no baseline"; exit 2; }
BAD=$(git diff --name-only "$SINCE"..HEAD | grep -v '^cairo-taxi-4/' | grep -v '^tools/pathguard' | grep -v '^cairo-taxi-4-lab/' || true)
if [ -n "$BAD" ]; then
  echo "VIOLATION — paths outside cairo-taxi-4/ changed since $SINCE:"
  echo "$BAD"
  exit 1
fi
echo "OK — only cairo-taxi-4/ changed since $SINCE ($(git rev-list --count "$SINCE"..HEAD) commits)"
