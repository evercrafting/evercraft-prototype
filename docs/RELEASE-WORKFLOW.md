# Evercraft release workflow

## Start work from a new chat

1. Identify the requested surface: the existing Home Screen Pages app, its protected account/Social service, the separately hosted app, or generated data. Read the target repo’s current instructions and handoff. Follow the authorized release owner for protected services; a historical repository link is not evidence of the live target.
2. Check current main, open pull requests, and the deployed revision if the issue affects a hosted build. Continue the existing PR when it owns the same behavior. If another agent owns overlapping work, pick a different scope or coordinate through the PR instead of starting a duplicate. Keep independent assigned work moving when a separate item is blocked.
3. For work the owner assigned, use the access already granted: edit an owned branch, run checks, push that branch, and open or mark a passing PR ready. These routine steps do not need repeated approval. Do not change another agent's branch, expand access, or push directly to main.
4. Leave the latest evidence on the PR using the template. Update the matching handoff when a milestone moves. The next agent should be able to start with the exact candidate, expected behavior, result, blocker, next action, who can take it, and the condition for retry without a copied chat message.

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

## Installed update checks

1. Match the current main revision with its Pages deployment and successful production verification. Inspect the ordinary URL rows for **both** sites. The verifier compares the exact worker and each pinned response with the reviewed revision. A cache-busted response alone cannot rule out a stale versioned URL or browser-specific HTML injection.
2. For a shell change, exercise the retained-client fixtures in `tests/installed-auto-adoption.browser.cjs`. Include an older client, a second tab, an unsaved draft, a reconnect, a partial install and an offline launch. A bad response must leave the working version intact. The worker can retry the canonical URL once with identical integrity requirements. It must read back every cache key before promotion.
3. From the exact deployed checkout with Playwright, Chromium and WebKit available, run both commands below. These use disposable guest browser contexts and the real sites. They are separate from offline unit tests.

```sh
EVERCRAFT_QA_ENGINE=chromium node tests/installed-live-adoption.browser.cjs
EVERCRAFT_QA_ENGINE=webkit node tests/installed-live-adoption.browser.cjs
```

Require a matching document, activated controller and cached app digest after reload. Wait for all shell entries to settle and compare each pinned digest. Record both origin results and the revision. An early partial count during installation is inconclusive.
4. Separately compare an authorized signed-in session before and after a real release. Reopen normally and compare the account and saved Library without clearing data. Record fresh login, retained upgrade and physical phone checks separately. Keep account details out of public logs.
5. On failure, retain the working cache. Compare expected and actual hashes at the exact failed URL. Check HTML transformations and versioned CDN responses before changing application logic. Never relax integrity checks. If rollback is necessary, follow the protected revert procedure and use a fresh shell version for changed runtime assets. Repeat verification.

## Coordinated integration and release readiness (owner-approved)

Use this existing workflow and the existing Release Desk, not a second queue or recurring agent. No global work pause: independent work and checks continue. Only an overlapping shared-file/cross-surface promotion is sequenced, and only until its exact dependency is ready. The protected gate remains the release sequencer; a contributor's PR is the single durable handoff.

- **Assignment intake:** identify existing work item/PR, implementation and integration owner, exact base, changed/shared paths, target surface, dependent candidate revisions, applicable acceptance and rollback before editing. Check open PR file ownership; coordinate shared app, auth, shell/cache, account schema or generated data changes in the owning PR. A historical Discovery or other build is a reference, not a release base: port the reviewed delta onto current main and preserve unrelated live work.
- **Preflight:** use the existing protected staging readiness, QA roster, credential expiry/renewal guidance, provider admission and current-base checks for the selected surface *before* expensive authenticated or deployment tests. Unrelated secretless work must not require account credentials. An actual owner-only approval or expiring credential is raised once with its exact safe action and run link, not left until repeated test attempts; never expose or copy secrets to an agent.
- **Execution:** keep product changes scoped. Reconcile current main before review and preserve all concurrent verified changes. Pair exact Pages/hosted/broker/database dependencies for capability activation; do not enable incompatible writers or regress existing screens. Record changed inputs and the reason for retry; no replay of a failed test on an unchanged exact candidate/base. Every candidate unit suite still executes. The trusted regression runner evaluates a baseline suite only if its corresponding existing candidate suite fails, retaining the exact old regression outcome and avoiding redundant successful-baseline runs. Mandatory checks, protected owner review, rollback, and live verification remain independent of these optimizations.
- **Sweep:** existing periodic and push-triggered sweep preserves active tests and dispatches a fresh head, or an opted-in behind-main head only if its latest terminal gate receipt is from a different tested base. Gate statuses carry that exact base; a repeat on the same head/base stays stopped until a meaningful change or a deliberate, evidence-based retry. Old unbound status receipts are evaluated once when otherwise eligible. A pending decision remains held; use the linked run/PR to resolve a genuine owner or infrastructure action. No new schedules, approval policy, or automatic release based on a status alone.
- **Completion:** actual live exact revision and applicable ordinary-user behavior verified; record rollback reference, outstanding physical-device checks (owner tests after digital), and owner-only exceptions if indispensable. Fix recurring release defects in narrow reviewed PRs and add test coverage; do not reopen solved incidents or impose optional hardening on unrelated passing releases.

### Shared shell reconciliation (generated fields only)

Opted-in same-repository PRs may be fast-forwarded by the trusted release gate when a concurrent release causes merge conflicts exclusively in the derived shell version, compact app digest or integrity manifest. The gate uses Git object data, does not run candidate code with write permission, merges normalized source, regenerates exact integrity, and refuses any remaining source conflict, missing asset, changed merge attributes, sensitive path, draft or unapproved branch. It never force-pushes or writes main. The new combined commit must run all ordinary checks, exact-head review and production verification. Real conflicts remain explicit; no independent work is paused.

### Parallel mandatory checks

The protected gate resolves one exact PR/head/main and sensitive-path classification in a read-only preflight. For an up-to-date candidate, the existing merged unit regression suite and all five existing read-only standard workflows (including both mobile profiles) begin independently from that resolution. Behind-main candidates retain the existing merge-test/reconciliation path; exact-head standards run after reconciliation on the new head. Native sensitive approval and the serialized final writer still depend on the complete suite, and the final gate rechecks current head/base, policy, exact results and the previous live baseline. No risk class omits any mandatory check.

Measure gate and production turnaround from the existing Actions runs (no new scheduler or service). Baseline sample: PR #907, gate [51217055862](https://github.com/evercrafting/evercraft-prototype/actions/runs/51217055862), 334s wall clock, unit job 74s including 50s of suites and slowest mobile job 126s; production verification [51217986072](https://github.com/evercrafting/evercraft-prototype/actions/runs/51217986072), 73s. This is a single pre-change measurement, not an SLA. Compare like-for-like exact-head releases after adoption; keep safety holds and physical-device acceptance separate. A changed head/base or policy may legitimately need another run; do not discard new evidence just because the PR number repeats.


## Emergency: restore the previous verified Pages application revision

For an incident caused by the latest installed/web Pages release, the repository owner can open that latest merged PR and select GitHub's **Revert**, then confirm **Create pull request**. Do not edit the generated branch or revert an older PR. The existing gate admits this owner-authored inverse only if its single parent is still current main and its entire tree equals main's immediate predecessor with a successful trusted production verification receipt. This is the only narrow exception to the preceding-live verification hold. Standard checks, native sensitive-path review, serialization, protected merging, publication, and production verification are not waived. Sensitive paths are ineligible for this emergency exception; a moving main or mismatched candidate stops without an automatic retry. Do not use this route for a simultaneous hosted Worker/broker change or a database/schema, account-continuity, cache-version or compatibility incident that needs a coordinated fix. Verify the served revision and installed-app cache behavior before declaring completion. It changes application code only, never rolls back user data. This native operation takes time for the normal checks and Pages build; it is not instantaneous. The separate hosted rollback and existing encrypted database restore proof remain separate; the paused #235 enterprise work is preserved and is not a prerequisite for this limited Pages route.

## Owner approval only when genuinely necessary

Owner-requested ordinary application changes, additive regression coverage and routine data refreshes stay on the existing automatic release path: no repeated human permission to implement or publish a passing routine change. Keep new independent coverage in additive test files when that preserves the actual regression contract. Do not edit production workflows or protected test contracts just to ship an unrelated feature; consolidate necessary related protected changes within their existing owning assignment, rather than requesting sequential partial approvals.

The exact non-executable PR description template (`.github/pull_request_template.md`) may be edited in the ordinary lane; creating, deleting or renaming it and changing any other `.github` path remain sensitive. Protected regression code changes (including fixture changes whose safety cannot be mechanically proven), test removal/renames and release/security controls remain subject to native exact-owner review. New independent regression cases belong in separate test files when possible; do not loosen a reviewed assertion or move it to evade review. For sensitive changes, keep the native exact-owner approval requirement unchanged. The existing exact-head checks and prior production-verification check also run read-only **before** exposing the native owner prompt, after the mandatory unit and standard checks all pass. The final serialized gate repeats these checks after approval; changed main/head, failed checks, unverified live baseline, and missing or rejected native approval remain fail-closed. Routine PRs skip the review-readiness job and native owner review. No new scheduler or write grant is introduced. Give the owner the exact enabled approval action only when this readiness join is green; do not solicit approval for unfinished checks or collect it again for unchanged work.

### Routine visual layout expectations without owner review
For Home Recent Decks timestamp top/right insets and compact Decks artist-credit bottom inset / Last opened lift, plus the listed Home/Library layout spacing targets, change only the matching CSS and the exact bounded integer `tests/fixtures/responsive-layout-targets.json` values. This fixture does not configure tolerances, disable checks, select tests, change selectors, or modify the protected executable browser contracts. All approved values currently match the deployed design. The protected loader rejects unknown/missing/noninteger/out-of-range values. No-overlap, clearance, in-bounds, identity, touch target, navigation, data and error checks remain fixed. The trusted release resolution requires both Home and Library responsive browser suites at 320px and 390px on Chromium and WebKit inside the existing exact-head mobile job whenever the target fixture or protected contract changes. A failing check stops release, not a new owner prompt. Moving other dimensions outside this specific safe envelope or changing executable protected regression behavior still requires the existing native review. Do not rewrite the protected tests for an ordinary target-only adjustment; use additive independent coverage where possible.
