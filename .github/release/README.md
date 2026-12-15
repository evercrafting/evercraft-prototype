# EverCraft automated release path (prototype / GitHub Pages)

Shared by every authorized worker: Dot, Codex workers, Magi and the restricted worker App. No worker approves another worker's PR.

1. Open a non-draft PR to `main` from a branch of this repository and enable auto-merge (`gh pr merge --auto --squash <pr>`).
2. **Release gate** (`release-gate.yml`, trusted code from `main`): runs every node unit suite on the PR head and its base and fails on any regression, requires every other check run on the exact head to pass, requires the branch to be up to date with `main`, blocks `.github/`, `CNAME`, `.nojekyll`, `.well-known/`, #504 and `qa/*`. On success it posts `evercraft/release-gate` and an APPROVE review by github-actions[bot] on that exact head SHA. A new push dismisses the approval (ruleset 29460352) and the gate runs again.
3. GitHub merges (auto-merge). GitHub Pages builds `main`.
4. **Production verification** (`release-verify.yml`): waits for the Pages build of that exact commit and checks the live files byte for byte against the commit. Result: `evercraft/production-verify` on the commit. On failure it opens a rollback issue.
5. **Rollback**: any authorized worker runs `.github/release/rollback.sh <sha>`. That opens a revert PR that goes through the same gate and auto-merges.

Re-run the gate: push to the PR, edit it, or dispatch `release-gate.yml` with the PR number.

## Owner approval boundary
Explicit owner approval is still required for sensitive or destructive changes: rulesets and repository settings, App or token permissions, secrets, `.github/` (workflows and this gate), deleting branches or history, and the QA class (#504, `qa/*`, never released). The gate refuses these paths and never approves them.

## Failure and recovery
The gate is GitHub-native, so no worker or droplet service is a single point of failure. If Actions is down or the gate errors, nothing merges: it fails closed. Re-run it once Actions recovers. The droplet reviewer App 6218436 is not in the merge path.
