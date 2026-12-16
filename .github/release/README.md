# EverCraft automated release path (prototype / GitHub Pages)

Shared by every authorized worker: Dot, Codex workers, Magi and the restricted worker App. No worker approves another worker's PR.

1. Open a PR to `main` from a branch of this repository and enable auto-merge (`gh pr merge --auto --squash <pr>`). PRs from Dot's worker App (bot 368116457) need nothing else: the gate marks their drafts ready and merges them.
2. **Trigger**: `release-gate-trigger.yml` (pull_request, no permissions, no checkout) signals every PR event, and its completion starts the trusted gate via `workflow_run`. `release-gate-sweep.yml` (every 5 min, on pushes to main, and after every gate merge) dispatches the gate for heads with no result and for opted-in PRs that fell behind `main`. Manual: `gh workflow run release-gate.yml -f pr=N`.
3. **Release gate** (`release-gate.yml`, trusted code from `main`): merges the PR head with current `main` in a read-only job and runs every node unit suite there against `main` (fails on any regression). It requires every other check run on the exact head to pass, and it blocks `.github/`, `CNAME`, `.nojekyll`, `.well-known/`, #504 and `qa/*`.
4. **Behind main**: if the tested PR is opted in (worker App, auto-merge on, or a `release/rollback-*` PR), the gate runs update-branch itself as github-actions[bot] and re-runs on the new head. Other PRs get a pending status that asks for auto-merge.
5. **Approval**: on an up-to-date, passing head the gate posts `evercraft/release-gate` success and an APPROVE review by github-actions[bot] on that exact SHA. Any new push dismisses the approval (ruleset 29460352), and the gate runs again.
6. **Merge** (serialized, one at a time): worker-App and rollback PRs are squash-merged by the gate, and other PRs by their auto-merge. Merges made with GITHUB_TOKEN start no push workflows, so after a gate merge the gate requests the Pages build and dispatches production verification and the sweep.
7. **Production verification** (`release-verify.yml`): waits for the Pages build of that exact commit and checks the live files byte for byte. Result: `evercraft/production-verify`. On failure it opens a rollback issue.
8. **Rollback**: any authorized worker runs `.github/release/rollback.sh <sha>`, or the droplet worker opens the same revert. The revert PR (`release/rollback-<sha12>`, title `Roll back <sha12>`) goes through the same gate and is merged automatically. GITHUB_TOKEN can't open the revert PR itself, because github-actions[bot] can't approve a PR it authored.

Note: GitHub starts no workflows for GITHUB_TOKEN pushes, so after the gate's own update-branch push no pull_request workflows run on the new head. The gate re-runs the unit suites on that head, and the author's earlier CI results cover their own commits.

## Owner approval boundary
Explicit owner approval is still required for sensitive or destructive changes: rulesets and repository settings, App or token permissions, secrets, `.github/` (workflows and this gate), deleting branches or history, and the QA class (#504, `qa/*`, never released). The gate refuses these paths and never approves them.

## Failure and recovery
The gate is GitHub-native, so no worker or droplet service is a single point of failure. If Actions is down or the gate errors, nothing merges: it fails closed. Re-run it once Actions recovers. The droplet reviewer App 6218436 is not in the merge path.

## Required checks and worker-PR rules (v3)
- **Standard checks run inside the gate.** On every PR head that is up to date, the gate calls the repository's standard test workflows as reusable workflows, loaded from main with read-only permissions. They are rules-interaction-tests, score-calibration, score-contribution-check, score-role-evidence and installed-username-onboarding (mobile iPhone 13 and Pixel 7). All five must succeed on that exact head before the gate approves or merges. A missing, skipped or failed result holds the PR. Zero checks never counts as passing. PR-triggered runs that are waiting for approval (`action_required`) are not counted.
- **Worker-App PRs.** The gate never auto-readies a worker draft whose title, body or labels say review-only, no deployment, rehearsal, drill, disposable, do-not-merge or QA-only. That includes the worker flow's default "Review only ... No deployment approval" body. The worker, or Dot, marks real assigned work ready for review. A ready worker PR is still held if it says rehearsal, drill, disposable, do-not-merge or QA-only, or if its diff contains only rehearsal or marker files. #504 and `qa/*` are never released.
