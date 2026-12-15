#!/bin/sh
# Authorized rollback for any worker: revert one main commit through the same automated release gate.
# Usage: .github/release/rollback.sh <main-commit-sha>   (gh logged in with push access)
set -eu
sha=$1; repo=evercrafting/evercraft-prototype
case $sha in *[!0-9a-f]*|'') echo 'usage: rollback.sh <sha>'; exit 2;; esac
short=$(printf %.12s "$sha")
git fetch -q origin main
br=release/rollback-$short
git checkout -q -B "$br" origin/main
git revert --no-edit "$sha"
git push -q origin "$br"
url=$(gh pr create -R "$repo" -B main -H "$br" -t "Roll back $short" -b "Rollback of $sha through the release gate.")
gh pr merge -R "$repo" --auto --squash "$url"
echo "$url"
