# Home Screen regressions

Run from the repository root with Node 20 or later, Git, tar and Playwright. Install Playwright in a disposable directory and point `EVERCRAFT_PLAYWRIGHT` at its package if it is outside Node’s module path. Set `EVERCRAFT_QA_CHROMIUM` to use a system Chromium or install the Playwright browser. Some mobile profiles also require the Playwright WebKit browser and its runtime dependencies.

```sh
node tests/home-screen-qa.cjs --list
node tests/home-screen-qa.cjs              # Node and mobile smoke checks
node tests/home-screen-qa.cjs creation exact offline
node tests/home-screen-qa.cjs operations
node tests/home-screen-qa.cjs diagnostics upgradeSwipeRecovery offline
node tests/home-screen-qa.cjs firstUse creation importDeck
node tests/home-screen-qa.cjs iconography
node tests/home-screen-qa.cjs updateCoherence offline
node tests/home-screen-qa.cjs provider printings exact network rules releaseWindows
node tests/home-screen-qa.cjs consistency playtest printings exact recommendations
node tests/home-screen-qa.cjs full negative
EVERCRAFT_QA_ENGINE=webkit node tests/home-screen-qa.cjs printings accessibility network resources
```

The runner starts a loopback server on a free port and executes suites serially. It reports each suite's duration and exits nonzero on failure. Individual failures include the Playwright output. The `node` selection requires no browser. The full matrix includes a sustained request and navigation soak, so use smoke or named suites for quick iterations and run the full matrix once before review. `EVERCRAFT_AXE_PATH` enables the accessibility suite's optional axe rules using a local axe-core script. Browser profiles exercise viewport, pointer, keyboard and simulated camera behavior. Physical devices and assistive technologies require separate acceptance.

The offline suite archives the shipped PR #353 revision from local Git history to exercise a real worker update. In a shallow checkout, fetch that commit, set `EVERCRAFT_QA_PREVIOUS_REF`, or provide an unpacked production checkout with `EVERCRAFT_PREVIOUS_BUILD`. The test uses a disposable browser profile and checks the exact cached shell, app and stylesheet bytes, the active worker version, offline reopening, and recovery from a simulated HTTP 503.

The negative selection alters only in-memory responses from an isolated loopback server. It requires the relevant assertions to catch a wrong-Oracle cache entry and missing focus restoration. A startup failure, timeout or unrelated assertion fails the negative check.

The local reminders suite uses a synthetic release feed. The older Social preview tests retain their assertions and require the protected Social QA fixture. This runner needs no real accounts, saved decks or production writes. Keep test-only changes out of the Pages deploy path unless the release owner is grouping them with an approved deployment.

When changing a shell version or a precached script or stylesheet, bump the relevant pins and run `node scripts/update-shell-integrity.cjs`. The Node suite detects stale integrity data. The update-coherence suite uses isolated Chromium profiles and exercises staged asset delivery, failed integrity checks, interrupted installation, waiting with two windows, and offline recovery.
