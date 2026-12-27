#!/usr/bin/env bash
# Read-only, revision-bound native GPU diagnostic. No deployment credentials,
# account login, runner registration, driver installation, or release receipts.
set -euo pipefail
usage() {
  printf '%s\n' 'Usage: bash scripts/run-linux-webkit-gpu-qa.sh <verified-live SHA> <candidate SHA>' \
    'Run in a disposable, clean candidate checkout on native Linux with a real display.' \
    'Requires Node 22, Python 3, Git, Playwright 1.56.1 and its Linux WebKit dependencies.' \
    'Set EVERCRAFT_PLAYWRIGHT to the absolute pinned module path (browser already installed).' \
    'GPU preflight is run before browser requirements; failed evidence stops the diagnostic.' >&2
}
[[ $# == 2 && "$1" =~ ^[0-9a-f]{40}$ && "$2" =~ ^[0-9a-f]{40}$ ]] || { usage; exit 2; }
baseline=$1
candidate=$2
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$root"
[[ "$(uname -s)" == Linux ]] || { echo 'Native Linux required.' >&2; exit 2; }
[[ "$(git rev-parse HEAD)" == "$candidate" ]] || { echo 'Candidate revision mismatch.' >&2; exit 2; }
[[ -z "$(git status --porcelain --untracked-files=no)" ]] || { echo 'Tracked source is dirty.' >&2; exit 2; }
git merge-base --is-ancestor "$baseline" "$candidate" || { echo 'Verified live revision must be an ancestor of the candidate.' >&2; exit 2; }
work="$(mktemp -d "${TMPDIR:-/tmp}/evercraft-gpu-qa.XXXXXXXX")"
printf 'Evidence directory: %s\nLive baseline: %s\nCandidate: %s\n' "$work" "$baseline" "$candidate" | tee "$work/revisions.txt"
diag="$root/tests/linux-webkit-environment.browser.cjs"
# No download/install or further testing on a machine that cannot prove GPU access.
node "$diag" --gpu-preflight 2>&1 | tee "$work/preflight.log"
[[ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]] || { echo 'No desktop display. Use the actual GPU-capable desktop, not Xvfb.' >&2; exit 2; }
[[ "${EVERCRAFT_PLAYWRIGHT:-}" == /* ]] || { usage; exit 2; }
node -e 'const assert=require("node:assert/strict");assert.equal(require(process.env.EVERCRAFT_PLAYWRIGHT+"/package.json").version,"1.56.1")'
[[ -z "${LIBGL_ALWAYS_SOFTWARE:-}" ]] || { echo 'Unset LIBGL_ALWAYS_SOFTWARE before running.' >&2; exit 2; }
# Read-only detached baseline; preserve evidence even if a later comparison fails.
git worktree add --detach "$work/live" "$baseline"
trap 'git -C "$root" worktree remove "$work/live" >/dev/null 2>&1 || true; printf "Evidence retained: %s\n" "$work"' EXIT
status=0
run_logged() {
  local label=$1 dir=$2 rc=0
  shift 2
  printf '\n--- %s ---\n' "$label"
  (cd "$dir" && "$@") 2>&1 | tee "$work/$label.log" || rc=$?
  printf '%s %s\n' "$label" "$rc" | tee -a "$work/results.txt"
  if ((rc != 0)); then status=1; fi
}
for port in 0 1; do
  run_logged "live-port-$port" "$work/live" env EC_LIVE_BASELINE_SHA="$baseline" EC_QA_REQUIRE_GPU=1 EC_QA_HEADED="$port" node "$diag"
  run_logged "candidate-port-$port" "$root" env EC_LIVE_BASELINE_SHA="$candidate" EC_QA_REQUIRE_GPU=1 EC_QA_HEADED="$port" node "$diag"
  run_logged "candidate-strict-port-$port" "$root" env EVERCRAFT_QA_ENGINE=webkit EC_QA_HEADED="$port" EC_MOTION_STRICT=1 EC_MOTION_WIDTH=390 node tests/interaction-scroll-pacing.browser.cjs
done
printf 'Diagnostic exit status: %s. Review all native/pixel/frame evidence; this is not a release receipt.\n' "$status" | tee -a "$work/results.txt"
exit "$status"
