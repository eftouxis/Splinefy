#!/bin/sh
# Φέρνει την τελευταία έκδοση του BRANCH και την κάνει ενεργή με μία κίνηση (symlink),
# ώστε το nginx να μη σερβίρει ποτέ μισοενημερωμένα αρχεία.
set -eu
BASE=${SPLINEFY_DIR:-/srv/splinefy}
REPO=$BASE/repo
URL=$REPO_URL
[ -n "${GITHUB_TOKEN:-}" ] && URL=$(echo "$REPO_URL" | sed "s#https://#https://x-access-token:${GITHUB_TOKEN}@#")

if [ ! -d "$REPO/.git" ]; then
  rm -rf "$REPO"
  git clone --quiet --depth 1 --branch "$BRANCH" "$URL" "$REPO"
else
  git -C "$REPO" remote set-url origin "$URL"
  git -C "$REPO" fetch --quiet --depth 1 origin "$BRANCH"
  git -C "$REPO" reset --quiet --hard FETCH_HEAD
fi

SHA=$(git -C "$REPO" rev-parse --short=12 HEAD)
REL=$BASE/rel-$SHA
CUR=$(readlink "$BASE/current" 2>/dev/null || true)
[ "$CUR" = "rel-$SHA" ] && exit 0

rm -rf "$REL.tmp"
mkdir -p "$REL.tmp"
git -C "$REPO" archive HEAD | tar -x -C "$REL.tmp"
rm -rf "$REL" && mv "$REL.tmp" "$REL"
ln -sfn "rel-$SHA" "$BASE/current.new" && mv -T "$BASE/current.new" "$BASE/current"
echo "splinefy: έκδοση $SHA ενεργή"

# κράτα μόνο την τρέχουσα και την προηγούμενη
for d in $(ls -1dt "$BASE"/rel-* 2>/dev/null | tail -n +3); do rm -rf "$d"; done
