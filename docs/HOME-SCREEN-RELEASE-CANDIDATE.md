# Home Screen release candidate

The production hold applies to the Pages app at https://evercrafting.github.io/evercraft-prototype/#/home. GitHub Pages uses its legacy build from the root of `main`. The pre-Social reference is #358 at `a3a99afc9b17e2b4a1fce3cbea14997ccf499839`. Assignment #25 is the final review on `work/home-screen-release-candidate`, descended from #366 at `9258440e2a15cb5f73f13a6ea507f43cb888b066`. Use the candidate PR for the exact tested head and check results. This review changes the Stack and first-use test fixtures and includes the follow-up requests for exact printing holds, export wording and success confirmations. The exact candidate head and current asset versions are recorded on #367.

| Assignments | PRs in order | Scope |
| --- | --- | --- |
| 1–6 | #343, #344, #345, #346, #347, #348 | Artwork streaming, startup and responsiveness, gesture and transition recovery, local save integrity, mobile viewport, visual consistency |
| 7–12 | #349, #350, #351, #352, #353, #354 | Reliability, network, resource cleanup, card and price identity, scanner recovery, accessibility |
| 13–16 | #355, #356, #357, #358 | Regression runner, shared startup and Rules, frontend hardening, cross-feature handoffs |
| 17–20 | #359, #360, #361, #362 | Exact artwork recovery, Decks Library capacity, cache and navigation write reductions, local diagnostics |
| 21–24 | #363, #364, #365, #366 | First use, coherent installed updates, provider resilience, Playtest and recommendation consistency |
| 25 | Candidate PR | Combined regression and release verification |

The merged commits for #343–358 are ancestors of the frozen release, including the #355 regression runner. The prep branches for #359–366 are ancestors of the combined candidate. Ancestry establishes inclusion. Behavioral evidence comes from the regression run and still depends on the handset checks below.

## Regression fixture corrections

- The mobile Chromium Stack trace delivered pointer and touch start/end to the intended Swamp result but sometimes emitted no click after the synthetic CDP drag and reload on that page. The test still performs both touch drags and checks cancellation and reorder. It now closes the app page and opens the same route in a fresh page within the same browser context. The restored order is checked before the land result is tapped. Existing land, resolution, APNAP and subsequent reload assertions are intact.
- The first-use test proxies the installed URL to the loopback candidate. It now drains the proxy's outstanding route handlers before closing the context, so an in-flight local asset fetch cannot reject after teardown. The iPhone and Pixel checks and all existing assertions are unchanged.

## Handset acceptance

Use disposable decks and approved synthetic accounts through the designated owners, first in the approved fixed-revision QA environment. Record the device and OS version, browser/install mode, exact shell and active worker, connectivity scenario and result.

- On an installed iPhone Safari Home Screen app and Android Chrome PWA, install and reopen, background and resume, go offline and reconnect, and transition from a previously installed release while preserving saved decks, exact printings, preferences, saved analysis and account session. Test with two app clients, close all clients for a waiting worker, and check cache/build agreement after reopening.
- Exercise Build the Stack tap, drag and cancellation, card-viewer swipes, keyboard focus, safe areas and sustained navigation. On physical iOS, hold an unselected alternate or promo printing and verify that the full-resolution in-app viewer opens in place of the native thumbnail callout. Tap a printing to verify normal selection. Check animation pacing with device instrumentation if a frame-rate claim is needed. Browser timing and synthetic gestures remain browser evidence.
- Check actual camera permission, resume, lens changes, low light, glare, and exact physical scan selection for foil, nonfoil and tokens. Browser fixtures cover interruption and exact results from known inputs. Confirm scanner results and outbound prices against the selected printing.
- Exercise VoiceOver and TalkBack dialog focus and return, announcements, large text and reduced motion. Keep Social and protected account capability acceptance with Magi and the approved paired-service workflow.

## Integration and Pages publishing

1. Wait for Magi and Dot to record that the hold is lifted in Release Desk #44 and identify the designated Pages integration owner and approved order. Check the Pages API source and latest successful build. Record both the exact current `main` and deployed commit, and keep a reference to the previous good runtime assets. They can differ.
2. Rehearse on an integration branch from that exact current `main`. Merge the checked candidate head with `git merge --no-ff <candidate-sha>` and resolve conflicts with the owners. Confirm both pinned commits are ancestors using `git merge-base --is-ancestor <sha> HEAD`. Inspect the combined diff for newer changes and scope. Use one protected integration PR so intermediate rolls of the frozen stack cannot publish separately. If `main` advances, repeat against the new base.
3. Verify the offered integration revision with `node scripts/update-shell-integrity.cjs --check` and `node tests/home-screen-qa.cjs full negative`. Run the installed update from the then-live SHA with `EVERCRAFT_QA_PREVIOUS_REF=<deployed-sha> node tests/home-screen-qa.cjs offline`. Validate the owner-approved staged pairing and handset matrix against that exact revision. Record required checks and reviews on the integration PR.
4. The designated owner merges through the protected Pages workflow after approval. The existing Pages source can publish immediately after a merge into `main`. Confirm the successful build's source commit from the Pages API and compare served bytes for `index.html`, its versioned app scripts and stylesheet, and `sw.js` against the corresponding committed files. Verify the pinned asset digests, registration scope, start route, loaded shell version and active worker in fresh and previously installed clients. Record the verified revision and rollback reference in the integration PR and Release Desk.
5. On an install-blocking mismatch or data regression, stop further releases and have the Pages owner use a protected forward rollback PR. Isolate the offending change from the current branch so independent Social and newer work are preserved. If restoring the prior Home Screen runtime, use the recorded known-good assets, assign a fresh shell/worker version to the restored runtime and regenerate its lock if present. Keep the origin, scope and storage formats. Verify the rollback off production from both the previous known-good release and the rejected release, then verify the exact served rollback bytes and installed reopening after publishing. Keep the rejected and known-good references for investigation.
