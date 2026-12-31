#!/usr/bin/env bash
# The dispatched successor can start before its parent completes. Never
# request policy renewal for a pending, failed, foreign or mismatched run.
set -euo pipefail
: "${SHA:?Missing exact Pages revision}"
: "${VERIFY_RUN_ID:?Missing protected verification run}"
: "${GITHUB_REPOSITORY:?Missing repository}"
[[ "$GITHUB_REPOSITORY" == evercrafting/evercraft-prototype && "$SHA" =~ ^[a-f0-9]{40}$ && "$VERIFY_RUN_ID" =~ ^[0-9]+$ ]]
for attempt in {1..24}; do
  result="$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$VERIFY_RUN_ID" | python3 -c '
import json, os, sys
r = json.load(sys.stdin)
repo, sha, run = (os.environ[x] for x in ("GITHUB_REPOSITORY", "SHA", "VERIFY_RUN_ID"))
if not (str(r.get("id")) == run and r.get("repository", {}).get("full_name") == repo
    and r.get("head_repository", {}).get("full_name") == repo
    and r.get("path") == ".github/workflows/release-verify.yml"
    and r.get("head_branch") == "main" and r.get("head_sha") == sha
    and r.get("event") in ("push", "workflow_dispatch")):
    sys.exit("Foreign or mismatched production verification run")
if r.get("status") == "completed":
    if r.get("conclusion") != "success":
        sys.exit("Production verification did not succeed")
    print("verified")
elif r.get("status") in ("queued", "in_progress", "requested", "waiting", "pending"):
    print("pending")
else:
    sys.exit("Unrecognized production verification status")
')"
  if [[ "$result" == verified ]]; then
    exit 0
  fi
  sleep 5
done
echo 'Exact production verification did not complete within the renewal handoff budget.' >&2
exit 1
