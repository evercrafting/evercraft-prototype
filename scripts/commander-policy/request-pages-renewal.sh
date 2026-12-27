#!/usr/bin/env bash
# Called only after the exact protected Pages production-verification job
# succeeds. Dispatch the existing publisher; never write or mint a seal here.
set -euo pipefail
: "${SHA:?Missing verified Pages revision}"
: "${GITHUB_REPOSITORY:?Missing repository}"
: "${VERIFY_RUN_ID:?Missing verification workflow run ID}"
[[ "$GITHUB_REPOSITORY" == evercrafting/evercraft-prototype && "$SHA" =~ ^[a-f0-9]{40}$ && "$VERIFY_RUN_ID" =~ ^[0-9]+$ ]]
repo="$GITHUB_REPOSITORY"
main_sha() { gh api "repos/$repo/git/ref/heads/main" --jq '.object.sha'; }
if [[ "$(main_sha)" != "$SHA" ]]; then
  echo 'Superseded Pages revision; the current release owns renewal.'
  exit 0
fi
# Bind the completed event to the exact successful production status, not
# merely the name of the workflow, a caller-supplied SHA or a PR check.
receipt="$(gh api "repos/$repo/commits/$SHA/status" --jq '.statuses[] | select(.context=="evercraft/production-verify" and .state=="success") | .target_url')"
if [[ "$receipt" != "https://github.com/$repo/actions/runs/$VERIFY_RUN_ID" ]]; then
  echo 'No matching exact production-verification receipt.'
  exit 1
fi
# No extra publication for an unchanged index already covered by a current
# seal. An absent or unreadable seal never grants authority; the publisher
# independently verifies all policy sources and the exact running consumers.
seal="$(gh api "repos/$repo/contents/commander/seal.json?ref=rules-data" --jq '.content' 2>/dev/null | base64 -d 2>/dev/null || true)"
covered="$(printf '%s' "$seal" | python3 -c 'import sys,json,datetime
try:
 s=json.load(sys.stdin); p=s["proof"]["consumers"]["pages"]; t=datetime.datetime.fromisoformat(s["status"]["commander"]["check"]["verifiedAt"].replace("Z","+00:00")); age=(datetime.datetime.now(datetime.timezone.utc)-t).total_seconds()
 if p["outcome"]=="verified" and 0<=age<12*3600: print(p["revision"])
except (ValueError,KeyError,TypeError): pass')"
if [[ "$covered" =~ ^[a-f0-9]{40}$ ]]; then
  current_index="$(gh api "repos/$repo/contents/index.html?ref=$SHA" --jq '.sha')"
  covered_index="$(gh api "repos/$repo/contents/index.html?ref=$covered" --jq '.sha' 2>/dev/null || true)"
  if [[ "$current_index" =~ ^[a-f0-9]{40}$ && "$current_index" == "$covered_index" ]]; then
    echo 'Current Pages index already covered; no redundant renewal.'
    exit 0
  fi
fi
if [[ "$(main_sha)" != "$SHA" ]]; then
  echo 'Pages changed during dispatch preflight; the newer release owns renewal.'
  exit 0
fi
gh workflow run rules-sync.yml --repo "$repo" --ref main -f publish_commander=true
echo 'Requested protected Commander renewal for the verified Pages release.'
