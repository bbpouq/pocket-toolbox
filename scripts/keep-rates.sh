#!/bin/sh
# Commits site/rates.json to the rates branch, which holds nothing else, unless it is there already.
set -e
[ -s site/rates.json ] || exit 0
blob=$(git hash-object -w site/rates.json)
if git fetch --depth=1 origin rates 2>/dev/null; then
  parent=$(git rev-parse FETCH_HEAD)
  if [ "$(git rev-parse "$parent:rates.json")" = "$blob" ]; then echo "The same rates."; exit 0; fi
fi
tree=$(printf '100644 blob %s\trates.json\n' "$blob" | git mktree)
day=$(sed -n 's/.*"date": "\([0-9-]*\)".*/\1/p' site/rates.json | head -1)
commit=$(git commit-tree "$tree" ${parent:+-p "$parent"} -m "Rates for $day")
git push origin "$commit:refs/heads/rates"
