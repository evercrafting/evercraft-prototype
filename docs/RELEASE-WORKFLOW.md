# Evercraft release workflow

## Start work from a new chat

1. Identify the requested surface: the existing Home Screen Pages app, its protected account/Social service, the separately hosted app, or generated data. Read the target repo’s current instructions and handoff. Follow the authorized release owner for protected services; a historical repository link is not evidence of the live target.
2. Check current main, open pull requests, and the deployed revision if the issue affects a hosted build. Continue the existing PR when it owns the same behavior. If another agent owns overlapping work, pick a different scope or coordinate through the PR instead of starting a duplicate. Keep independent assigned work moving when a separate item is blocked.
3. For work the owner assigned, use the access already granted: edit an owned branch, run checks, push that branch, and open or mark a passing PR ready. These routine steps do not need repeated approval. Do not change another agent's branch, expand access, or push directly to main.
4. Leave the latest evidence on the PR using the template. Update the matching handoff when a milestone moves. The next agent should be able to start with the exact candidate, expected behavior, result, blocker, next action, who can take it, and the condition for retry without a copied chat message.

## Private-development acceptance

For an authorized, reversible Home Screen update, test the exact candidate before publication in mobile Chromium and WebKit. Exercise the normal entry points and affected flows, including installed upgrade/reopen, data and session preservation, and shell/service-worker coherence when relevant. Run the affected regression and security checks and all applicable automated release checks. Pin the prior known-good revision and verify the rollback path before publishing through the established protected workflow.

Physical iPhone and Android acceptance normally follows production publication on the existing install. Record it separately from virtual coverage, including the build tested and any gaps. Require a targeted physical check before publishing only when a specific material risk cannot be adequately verified virtually, especially irreversible data loss, security or authentication failures, or destructive migrations. State the risk and what the device check must prove in the PR. Preserve all applicable independent review, authorization, and environment protections.

## Use one release record per change

The PR is the shareable work record. It owns the work item and links its test evidence and release evidence. Use the repo handoff as the index, not as a second detailed status ledger.

| State | Evidence to record |
| --- | --- |
| Working | Owner, target repo and surface, current base and branch |
| Review ready | Exact candidate revision, checks run, results and remaining gaps |
| Staged | Actual deployed revision and the result from the user-facing entry point in existing staging |
| Live | Actual live revision and smoke-test result, plus the rollback reference when applicable |
| Blocked | First unmet gate, why it failed, and the smallest next action |

A branch or merged PR is not proof that a change is live. A mobile Chromium profile is not a physical iPhone or Android pass. A successful web form submission does not prove that the installed shell uses the same backend or authorization.

## Keep deployments separate

| Release surface | Proof that belongs to it |
| --- | --- |
| Existing Home Screen Pages | Successful exact Pages release, served shell and service worker match, prior artifact retained. Actual handset acceptance is separate. |
| Installed account and Social | Authorized protected QA for the exact capability and compatible phone revision. Renewal alone does not validate groups or media. |
| Separately hosted app | The authorized release owner's exact verified staging and production records and public runtime revision. Does not prove the phone build. |
| Generated data | Published snapshot and the actual consumer's refresh. Does not prove a shell or backend release. |

- **Staging:** use an existing, verified staging target and its QA accounts and data. Reuse the approved deploy runner when it can target that exact service. Check the artifact and destination before deployment; verify the served revision afterward. Do not point staging at production, reuse live credentials, or alter another team's QA route just to make a check pass.
- **Live:** routine releases for assigned Evercraft work may proceed without repeat owner approval through the designated integration role or protected release job. Other agents hand off via a checked PR; nobody needs direct production credentials for routine development. Preserve required checks and reviews and honor release holds. A merge to a deploy branch can publish immediately. Preserve the current release and rollback target, don't replace newer work, and verify recovery before changing production data or running migrations. Keep saved decks, sign-in, and the install path intact. Changes to release scope, credentials, spending, or production settings are not routine branch work.
- **Secrets and records:** no credentials, raw user data, private service identifiers, or private incident details in the public repo, PRs, or logs. Put private operational evidence in the private app's handoff/release record under existing access.
- **Automation:** prefer repeatable checks with no live writes. A check must fail closed if the repository, branch, exact revision, target, or required evidence cannot be verified. Don't turn on deployment or paid jobs just to make the queue look active.
