# Analysis snapshot QA

Prototype draft `codex/analysis-snapshot-qa`, based on Pages commit `9a9dbd9`. The current release and its layout are unchanged.

## Local browser

390 × 844 Chromium, fresh page for each first run, bundled data and off-origin calls blocked. Timed from the action to the visible ready status. These samples include browser scheduling and are separate from physical handset or network measurements.

| Deck | Cold | Repeat | Score | Bracket | Distinct cards with a recorded role result |
| --- | ---: | ---: | ---: | ---: | ---: |
| Gandalf | 253 ms | 3,681 ms | 85.9 | 4 | 74 |
| Kaalia | 170 ms | 60 ms | 75.3 | 4 | 95 |
| Gisa | 165 ms | 67 ms | 81.3 | 3 | 71 |

A role result can explicitly have no supported role. Bracket remains a construction assessment with partial combo coverage. The benchmark does not certify play intent or subjective scoring accuracy.

## Exact deck fixture comparison

Each list is 100 cards. Node cold samples include a new engine initialization from disk; repeat samples time the second analysis in the same runtime. Times are single local samples in milliseconds. All eleven produced the same automatic Score, Bracket, swap pairs, engine candidates and role counts on repeat and across builds. The displayed featured list now removes repeated cuts and unsupported token claims. The draft supplies the deltas from the same scored swaps rather than starting extra idle scans. In a separate Gandalf case, confirmed Stax was honored and all three explicitly protected cuts were excluded.

| List | Baseline cold / repeat | Draft cold / repeat | Score | Bracket |
| --- | ---: | ---: | ---: | ---: |
| Gandalf | 154 / 31 | 96 / 28 | 85.9 | 4 |
| Kaalia | 77 / 46 | 84 / 35 | 75.3 | 4 |
| Gisa | 70 / 23 | 52 / 20 | 81.3 | 3 |
| HeavenlyInferno_CMD | 64 / 20 | 49 / 20 | 57.7 | 2 |
| SwornToDarkness_C14 | 47 / 16 | 118 / 28 | 35.6 | 1 |
| LimitBreakFinalFantasyVii_FIC | 107 / 29 | 74 / 22 | 46.2 | 1 |
| ExplorersOfTheDeep_LCC | 45 / 11 | 39 / 11 | 51.9 | 1 |
| VelociRampTor_LCC | 64 / 20 | 52 / 21 | 43.3 | 1 |
| VirtueAndValor_WOC | 61 / 23 | 64 / 26 | 45.9 | 1 |
| DivineConvocation_MOC | 70 / 22 | 63 / 19 | 59.6 | 1 |
| EternalMight_DRC | 64 / 25 | 60 / 25 | 64 | 1 |

Use the existing `tests/fixtures/analysis-decks.json.gz` fixture from prototype draft #35. The benchmark does not acquire fresh card data. Run the draft-side benchmark with an untouched directory extracted from `9a9dbd9`.

```sh
node tests/analysis-snapshot.bench.cjs BASELINE_DIR FIXTURES_JSON_GZ
```

Serve the draft locally and run `tests/analysis-snapshot.browser.cjs` with Playwright available. Optional variables are `EVERCRAFT_TEST_URL`, `EVERCRAFT_PLAYWRIGHT` and `EVERCRAFT_QA_CHROMIUM`. Independent reviewer judgments, physical analysis timings and full combo coverage remain open.

## Card artwork follow-up

On the untouched live baseline `9a9dbd9`, Chromium at 390 px started from a fresh browser context with its service worker disabled. A held Ainok art response kept Adeline visible, then the new image appeared in the same viewer after the request was released. A second run aborted Archon's artwork. The viewer showed its retry message and the same-session swipe after network recovery loaded Archon. Startup produced a working viewer with assembled bundled art. This did not reproduce the reported restart-only stall or measure Safari or PWA cache behavior. The existing iPhone swipe pass stands. Keep P13 open until the physical cold-start/cache pass and any recurrence can be observed. Artwork, swipe code and layout were unchanged by this follow-up.
