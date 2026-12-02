# EverCraft backlog pilot

The setup PR targets `main`. The current product draft remains PR #35 at `bf1aa30`. The pilot initializes its own `codex/backlog-pilot-work` branch from that immutable token checkpoint and resumes that dedicated branch on later starts. It never pushes to `main` or PR #35. Review any work from the dedicated branch as draft work before considering integration.

The ordered [queue](BACKLOG-QUEUE.json) reconciles the prototype handoff and the separate [application queue](https://github.com/evercrafting/evercraft/blob/main/docs/QUEUE.md). The coordinator selects only approved prototype items. The production application, physical devices, cross-device accounts, and release approvals remain outside this run. Deferred features in HANDOFF remain deferred.

## Dry run evidence

Run `python3 scripts/backlog/pilot.py dry-run` from the checkout. There are two runnable dummy items and one blocked control. The second dummy depends on the first. The observed trace was:

```text
SKIP await-phone (physical phone required)
START dummy-1
PASS dummy-1
SKIP await-phone (physical phone required)
START dummy-2
PASS dummy-2
STOP pilot limit reached (2/2)
```

The dedicated setup-branch push can trigger only this secret-free dry run. A full paid run requires explicit manual dispatch. Unit tests run with `python3 -m unittest discover -s scripts/backlog -p 'test_*.py'`.

## Enable from an iPhone

1. Use Safari to open the setup PR. If GitHub hides repository controls, use Safari's **Request Desktop Website**. Review and explicitly approve merging the setup-only workflow, queue and scripts into the existing default branch, `main`. GitHub requires the workflow file on the default branch for manual dispatch. There is no need to change the repository's default branch or merge PR #35.
2. In the repository, open **Settings → Secrets and variables → Actions → Secrets → New repository secret**. Name it `OPENAI_API_KEY` and enter a dedicated OpenAI API project key in the secret form. The OpenAI account needs API billing to run Codex. Keep the value in GitHub's secret form.
3. In **Settings → Secrets and variables → Actions → Variables → New repository variable**, set `EVERCRAFT_PILOT_ENABLED` to `true`. If the organization restricts GitHub Actions or workflow-token branch writes, an administrator must allow the listed actions and allow this workflow to write **only its dedicated draft branch** through the repo's rulesets. Leave the default branch and PR #35 protected.
4. Open **Actions → EverCraft backlog pilot → Run workflow**. Select branch **main** and mode **dry-run** first. Verify the step summary shows both dummy items and the skip. Then manually start mode **pilot**. The action may consume API credits for up to two tasks. There is no schedule.
5. To stop an active run, open it in **Actions** and tap **Cancel workflow**, then confirm. Set the enable variable to `false` to stop future pilot starts. An already running job uses the enable value from its start, so cancel it separately. The workflow uses one concurrency group. An additional dispatch can queue behind the active run.

## Pilot outcomes

Each slot starts the first unblocked approved item and checks the local work before proceeding. Failed acceptance never advances the item to done. A documented external blocker is recorded and an independent item can run in the remaining slot. A failed Codex Action stops subsequent slots. Checkpoint commits and the handoff are staged locally as each slot finishes, then saved to the dedicated branch by a separate job that checks lineage and file scope without executing the draft code. Canceling before the artifact is saved can leave the current run's changes available only in logs. A failed or blocked item requires a reviewed requeue before another attempt. This pilot has no automatic merge, deployment, or repeat scheduling.
