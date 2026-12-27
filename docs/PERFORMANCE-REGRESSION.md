# Motion and regression acceptance (#901)

Do not classify a timing diagnostic as a pass when its control is invalid.
The existing protected mobile browser suite measures the seven core scroll
routes with real native wheel motion, plus the existing touch/edge-back,
sheet and card-viewer behavior checks. The shared viewer transition suite
also protects intermediate geometry, opacity, image identity, interrupted
animations, duplicate overlays and exact return position.

## Frame budget

The foreground idle control and two moving native scroll controls must
establish a credible cadence independently of the app. A measurement with
an invalid control is **uncalibrated**, never green. All app samples must
move, be visible and contain at least 20 valid intervals. The p95 bound is
1.25 times the control median; max is 2.25 times that median; no interval
over 50 ms is acceptable. Example targets, not device measurements:

| Refresh rate | Ideal interval | p95 budget | Max budget |
| --- | ---: | ---: | ---: |
| 60 Hz | 16.67 ms | 20.83 ms | 37.50 ms |
| 90 Hz | 11.11 ms | 13.89 ms | 25.00 ms |
| 120 Hz | 8.33 ms | 10.42 ms | 18.75 ms |

In this protection draft, Chromium, Linux virtual-display WebKit and independent Linux headless WebKit are all strict on the existing protected lane. A failed or invalid calibrated run in any mode blocks release. Headless and virtual samples stay separate; do not relax, substitute, or label either as physical 120 Hz.

A browser rAF sample measures scheduling opportunities, not scanout.
Physical verification requires installed iOS ProMotion and Android
high-refresh hardware, actual measured refresh cadence, real touch scroll,
card open/zoom/close, edge/swipe interruptions and cold launch/resume;
record the exact build, device, active refresh mode, samples and verdict.
A simulator, emulated device profile or screen recording alone is not
physical 120 Hz proof. A reduced-motion configuration must remain functional.

## Regression retention

The trusted release classifier requires the existing exact-run native
owner review for removals/renames of tests or fixtures and edits to
critical motion, visual, gesture and release-browser test contracts.
Ordinary source changes and new tests do not need a new approval lane.
Never remove tests to obtain a pass. Intentional test retirement or
rollback of a test-adding commit remains possible via existing sensitive
release review; do not create a second recovery system.

For a digital high-refresh session set `EC_MOTION_EXPECT_HZ=120` with the strict measurement mode; the independent idle and native-scroll controls must confirm a cadence within 10% of the requested 120 Hz. A 60 Hz VM or iPhone-shaped profile must be reported as uncalibrated for this requested mode. The shared viewer regression also samples the actual animation geometry and artwork identity at simulated 8.33 ms animation timestamps. Simulated motion sampling does not establish hardware scanout, or that the CI host presents frames at that rate.


### Scoped compositor experiment (draft; not acceptance)
The optimization matrix preserves the complete dock, glass, controls, approved gestures and decorations. It isolates the fixed dock container versus its material/foreground, tests confined layer hints without globally promoting views, and independently separates New Releases box and text shadows. Only exact frozen pixel parity plus comparable geometry and repeatable pacing improvement admits a candidate to paired live application replay. No disabled shadow, hidden dock, or synthetic runner is a production or physical 120 Hz pass. Existing acceptance and thresholds remain mandatory.


### Candidate: New Releases only; strict all-engine acceptance
Both headless and virtual-display WebKit and Chromium must pass calibrated frame pacing, with identical budgets and separate raw evidence. Both WebKit modes execute before their status is enforced. New Releases alone receives the tested scroll-layer + explicit existing shadow-surface hints; no shadow, blur, sticky tab, artwork, text, selected state, gesture, dock or other route is changed. The actual CSS candidate is replayed against the disabled baseline in both engines, and frozen geometry/pixels must match at rest and scroll. The same release gate must pass real responsive New Releases, sticky-set selection and dock highlight behavior. New approach for Home isolates the app root in test-only copies; no unproven Home/dock runtime modification. Strict misses are release blockers, not physical 120 Hz evidence. No blanket compositor promotion.


### Renderer-specific follow-up after visual gate rejection
Exact runtime candidate `084f21b` on WebKit improved paired live New Releases p95 47–49 to 22/22, max27/29, identical frozen pixels; both strict WebKit modes still red. Chromium candidate visual parity rejected (0.208% and 0.847% pixels over 3-channel tolerance, max192/216); no deploy. Do not apply promotion to Chromium. This follow-up gates the candidate using a tested feature combination and asserts actual computed admission on WebKit and non-admission on Chromium (fallback is original CSS). Closed native reminder-details content had a nonzero shadow-bearing rect in the inventory; explicitly retire only that closed panel on the gated path, preserving open state and all existing reminder checks. Reconcile the newer #986 scan-corner fix without changes to rim/artwork/geometry. No Home/dock runtime changes. Retest actual CSS and exact pixel/geometry parity in both engines, mandatory strict seven-route checks, and original gestures and recovery. Do not mark ready or deploy on a miss.


### Safety disposition: capability-scoped experiment rejected, runtime restored
`5155c62` (run 51509608980) proved correct engine admission: Chromium retained transform none/will-change auto, zero pixel differences, 7/7 strict green, real dock/Release layout/sticky/recovery passed. WebKit admitted the capability guard; closed native details panel computed display none/height0; frozen screenshots identical in both modes. New Releases headless live enabled p95 35/42 max46/49 vs disabled p95 79/83 max84/94, virtual enabled p95 22/23 max24 vs disabled 22/23 max23/28. Thus not green. The real WebKit revealed-set down-scroll to Marvel failed its required multi-frame choreography, despite other responsive, dock, corner/rim and viewer tests passing. Strict full-route test did not execute on that failed job; do not misstate as a timing pass or assign unproven sole causality. Reject this runtime candidate and restore the current approved exact main runtime CSS/index/worker; retain candidate source in commit history, repeatable attribution script, compulsory dock/Release/gesture regression checks and independent strict Chromium/headless/virtual WebKit budgets. No default experimental compositor variants on release lane. Never alter the approved sticky animation or hide the dock as a performance workaround. Next distinct work requires detailed WebKit renderer trace and shadow rasterization/scroll ownership analysis; no repeated blind layer hints or global changes. Physical 120 Hz remains a separate on-device acceptance, not synthetic frame-step proof.

### Native renderer attribution (diagnostic, not acceptance)

`tests/webkit-native-render-trace.browser.cjs` records native WebKit Inspector Timeline and LayerTree events using the CI-pinned Playwright build. It compares real wheel movement on a simple native control, live Home/New Releases/Decks, and script-free clones. Dock-hidden and shadow-disabled clones are **diagnostic controls, not production candidates**. The native timeline reports inclusive event durations, layer paint counts, composited bounds, memory and layer churn. Inspector overhead is excluded from strict acceptance; no instrumented result can turn a red gate green. Run on the investigation branch or explicitly with the installed QA browser. Physical high-refresh evidence remains separate.

The first draft run `51511454060` had a native session-access mismatch before profiling, not a native trace. Its uninstrumented strict Chromium and virtual-display WebKit checks passed all seven routes; strict headless WebKit remained 1/7, max90ms. The next diagnostic resolves the pinned driver server `Page.delegate` property (also supports legacy `_delegate`), reports attachment capability, degrades LayerTree failures explicitly without suppressing Timeline, and covers all six previously red routes. No timing thresholds changed.

### Native trace completed — run 51512261567, head 0506280

17 native captures completed. Native control p95/max 17/17 ms. Instrumented live New Releases max219 ms but largest recorded synchronous Paint 0.71 ms, FunctionCall 0.29 ms, Layout 0.65 ms, RenderingFrame work 6.44 ms; frozen max93, no-shadow control max46, restored max89. Home live max115, frozen59, dock-hidden36, restored51. Dock-hidden reduced estimated Home layers 13→8, memory 1.67→1.19 MB; shadow-off reduced New Releases layers 20→14, memory 2.18→1.55 MB. These controls never ship. All layer paint counts were zero (not usable as proof of no repaint); Inspector does not account for full asynchronous renderer wait. Decklist live style recalculation 72.88 ms total inclusive across six events, max 20.08 ms; frozen largest RenderingFrame work 2.26 ms. Uninstrumented strict headless 1/7 max107 ms, virtual 4/7, Chromium7/7. Linux Playwright launcher uses separate WPE/headless and GTK/virtual ports; record actual installed backend and /dev/dri rather than trust emulated WebGL labels.

### Narrow candidate — Decklist selection layout reads

Reuse geometry already read by `revealDecklistCategory` before changing selection; skip only observer records for the exact already-applied selection. New/changed surfaces, resize, fonts, other mutations retain original reads. Preserve `.on`, aria-current, existing smooth rail and vertical scroll, dock, CSS and reduced motion. Pair real controller read counts and alignment vs the observer path, test actual Decklist journeys before the strict samples (no check removed) and native traces on identical host with test-only legacy replay. Reconcile current main Home redesign and all three-width checks. No deployment if any behavior or strict timing test remains red; instrumentation never counts as physical or strict pacing evidence.

Reconciled current protected `7839d3d` card-transition release without modifying its logic; retained its new Decklist viewer/backdrop browser suite and merged its viewer transition assertions with the earlier high-refresh samples. Exact combined app/index/worker shell pins and local sliding contracts verified again.

First narrow candidate `99f3a64` / `b2af5cf` was not acceptable: actual Chromium read-count probe showed 1/1/1 despite all selected-label/underline geometry matching. Native pinned runner confirmed WPE MiniBrowser under webkit-2215, 4 CPUs, /dev/dri only card1 (no renderD node). Native initial live recalc max21.05 ms vs warm legacy0.41 and warm restored0.48; do not mistake startup-vs-warm differences for a fix. Cause of failed fast-path probe: app route logic and jump controller are in separate lexical closures; the originally proposed callback never reached the app's scoped callback. Replace it with a synchronous rail-local DOM selection event; validate exact connected selected node and positive measured geometry, retain original fallback for any unknown/changed surface, and add balanced warm ABBA native comparison with separate cold sample. The regression assertion is unchanged; no production debug interface. No release while red.

### Confirmed Decklist optimization, remaining WPE renderer path

Run [51515222276](https://github.com/evercrafting/evercraft-prototype/actions/runs/51515222276), exact `54db016`: both engines paired read counts fast0/legacy1/restored0, selected label identical, subpixel alignment identical; real 320/390 WebKit, 320/430/920 Chromium section jumps, reduced motion, active underline, regrouping and horizontal visibility PASS. Chromium 7/7 strict green max16.8 ms. WebKit virtual 5/7, Home max42 and New max40; headless 1/7 max148 New. Paired instrumented warm Decklist p95 21/22/22/21, max29/28/28/28 (small, not proof of large timing gain). Actual headless WPE process `webkit-2215/minibrowser-wpe/bin/MiniBrowser`, Hyper-V `hyperv_drm` card1 only/no renderD node. Render-thread waiting not accounted for by main-thread Timeline; do not call this hardware ProMotion. The native layer reason shows settled 3D dock/segmented indicators inducing overlap layers in foreground content; next test-only phase compares stationary 2D/static indicator geometry to original, native LayerTree counts, exact frozen screenshots at rest/scroll and paired live samples. Never change the dock's material, selected color, text, geometry or motion; do not admit a candidate without parity and actual acceptance. Reconciled independently published card-directory/draft/account-state release `011a42d` and regenerated exact shell pins.


### Admission of new and changed surfaces (owner follow-up)

For every new scroll owner, destination, gesture, animation, overlay or material, the owning PR must identify the corresponding existing behavior and native performance fixtures; extend them when the new path is not exercised. The seven original route samples are a minimum, never proof of an untested new route. Measure the actual newly mounted surface and interaction, including cold first interaction and warmed repeat, representative narrow mobile and reduced-motion behavior. Preserve exact visual identity, the persistent dock, controls, data, navigation and gesture continuity. Exercise native input in Chromium and both independent calibrated WebKit modes, using the same refresh-relative budget and retaining all older cases; unexercised mandatory coverage, uncalibrated measurements and over-budget samples are not release passes. Document the specific fixture and exact-head result in the existing PR/release evidence. Use the existing protected test-retention review and release/rollback workflow; no new pipeline or recurring job. This is an explicit feature-author responsibility, not an assertion that arbitrary future routes are automatically discovered or that physical device scanout can be guaranteed.

### Attribution follow-up (non-acceptance)

Native trace now retains bounded local script coordinates and event parent chains, preceding style/layout invalidations, and the highest-cost recorded render work. A native timeStamp marker correlates rAF gaps with overlapping native events only when one valid, narrow clock bracket exists; otherwise attribution is explicitly unavailable. Nearby events are candidates, not proof of causality, and no profiler evidence replaces uninstrumented acceptance. The new focused diagnostic compares first wheel movement, two warmed repeats and script-free clones of New Releases, Decks and Decklist with unchanged app bytes. Do not use a diagnostic green result to authorize release.


### Artwork failure coalescing candidate (not yet accepted)

The prior native source trace identified exact-printing Decklist image fallback DOM replacements during live cold scroll while the isolated guest fixture intentionally denies external artwork. Batch only asynchronous failed exact-printing Decklist tile recovery commits before the next paint, with a 34 ms timeout backstop for throttled rendering. Other surfaces, explicit artwork actions, successful decoding, printing identity, existing placeholder and retry state remain unchanged. Detached or repurposed image nodes cannot receive stale fallback. The existing mobile lane runs the controlled real-browser three-error batching, grid/list placeholder raster and exact-printing reconnect comparison against the old immediate commit. This controlled test is not performance timing. Native cold fresh-document ABBA retains the denied-art path, compares the actual current batch against the test-only immediate path, reports failure counts and real native events. A separate New Releases test-only material A/B measures a stable hidden header frost box versus the original visibility threshold and checks exact frozen pixels; no CSS hint, disabled dock, blur, shadow or artwork change ships. Do not accept a visual, behavioral, calibration or frame-budget miss; physical 120 Hz remains separate.

### Linux native renderer attribution — 2026-12-24 (diagnostic only)

Production baseline `f6450998503097e86344c5b3324bca81cbc65f1c` (protected #981 release), exact checked-out app, no runtime source or approved material changes. Hosted Ubuntu 24.04, four CPU, Hyper-V DRM card1, no renderD node. Native EGL/GLES successful draw/readback [64,128,191,255], zero GL errors; Mesa llvmpipe LLVM 20.1.2 with default and forced LIBGL_ALWAYS_SOFTWARE=1. Browser process observations agree (Mesa/LLVM/Gallium, no readable DRM FD); JavaScript WebGL's Apple GPU label is not proof of acceleration. No self-hosted runner configured for this repository.

GTK [51633727753](https://github.com/evercrafting/evercraft-prototype/actions/runs/51633727753/job/159599118903) and WPE [51634353275](https://github.com/evercrafting/evercraft-prototype/actions/runs/51634353275/job/159601227192) independently compared default/forced/forced/default, three frozen routes each. All 24 frozen rows had real 320px wheel movement, equal geometry and zero changed RGBA pixels at rest and +320px; no cgroup quota throttling or CPU steal. Frozen frame p95/max in ms, in arm order:

| Route | GTK p95/max | WPE p95/max |
| --- | --- | --- |
| Home | 17/17, 17/17, 17/17, 17/17 | 366/366, 37/41, 33/39, 30/39 |
| Decks | 22/22, 22/22, 22/24, 22/22 | 50/57, 48/56, 51/54, 48/55 |
| New Releases | 25/25, 23/26, 24/25, 24/26 | 242/242, 64/69, 62/75, 60/68 |

All WPE frozen rows over budget; comparable GTK rows on Decks/New also over budget. Two WPE live input samples stationary and explicitly invalid—not performance passes; no inference about live input without a valid sample. First GTK run's WPE fixture stopped at a stationary wheel; one bounded fixture-only correction retained invalid input and completed independent frozen samples. No additional retry. Native software path is established and frozen stalls exclude app JS as the sole explanation; they do not prove all latency originates from the renderer, or predict actual phone scanout. The experiment's success means evidence completeness, not strict acceptance.

Retain the diagnostic source/tests, remove temporary hosted push/job wiring after the one-shot run, no new schedules or provisioning. Next controlled comparison: same workload and exact revision on a trusted GPU-backed Linux host, verify native backend and compositor, maintain every existing threshold; no assumption GPU alone fixes it. Existing cross-engine Decklist bounds/underline and artwork fallback batching candidates need clean reconciliation against current main and strict exact-head validation before shipping. No alterations to protected release, approved visuals, persistent dock, data, cache behavior or thresholds based on this diagnostic. Physical 60/120 Hz Apple and Android device validation is separate.

### GPU-backed Linux qualification (owner follow-up, diagnostic only)

The installed Pages repository is on a personal GitHub Pro account with no configured self-hosted runner. GitHub-hosted GPU larger runners require an organization/enterprise Team or Enterprise Cloud plan (https://docs.github.com/en/actions/how-tos/manage-runners/larger-runners/use-larger-runners?platform=linux). Do not change account plan, create a runner, enable billing or schedule jobs to obtain a green result. Reuse a trusted, available GPU-backed Linux test machine when explicitly available; keep its QA checkout disposable, read-only with respect to the live origin, no secrets/user account or release permissions.

From the **exact production-benchmark checkout**, with the separately checked-out diagnostic revision in `../diagnostics`, the existing pinned Playwright 1.56.1 and installed Linux WebKit dependencies, first run:

```sh
node ../diagnostics/tests/linux-webkit-environment.browser.cjs --gpu-preflight
```

A native try must show a direct render-node character device/known non-virtual kernel driver, recognized non-software native EGL renderer, native context/draw/readback, and an open matching render-node FD. The explicit forced arm must show known software rendering and no render-node FD. Any unavailable, unknown, or contradictory evidence fails closed. The current CPU-only scratch host is correctly rejected (native default/forced both llvmpipe, no render node); six focused unit tests, JS syntax and Python compilation pass. This is a preflight, not a hardware measurement.

Only on a qualified host, from the exact verified benchmark checkout (set the actual verified live SHA; use a real GPU-capable display for GTK, not a software Xvfb substitute):

```sh
export EC_LIVE_BASELINE_SHA=f6450998503097e86344c5b3324bca81cbc65f1c
# Substitute a later SHA only after independently verifying its live release.
test "$(git rev-parse HEAD)" = "$EC_LIVE_BASELINE_SHA"
export EVERCRAFT_PLAYWRIGHT="/absolute/path/to/pinned/node_modules/playwright"
EC_QA_REQUIRE_GPU=1 EC_QA_HEADED=0 node ../diagnostics/tests/linux-webkit-environment.browser.cjs
EC_QA_REQUIRE_GPU=1 EC_QA_HEADED=1 node ../diagnostics/tests/linux-webkit-environment.browser.cjs
```

In each same-host ABBA comparison the default frozen native-wheel interval must include increasing DRM render/graphics-engine accounting on matching render-node/client/engine in a WebKit process descended from this test process. Forced software must have readable owned process observations without a render-node FD, in addition to the native preflight. Missing fdinfo support, virtual or unknown device, process attribution uncertainty, stationary input, pixel difference, calibration failure or other missing comparisons are not proof; retain raw results. Positive DRM activity is evidence of native WebKit graphics work, not proof of physical scanout or all compositor work. The 12 frozen rows per port and original geometry/pixel/native wheel constraints remain unchanged. Ordinary software-host diagnostic mode is unchanged. A qualified GPU contrast remains diagnostic only; the independent seven-route strict suite and actual physical 60/120 Hz iOS/Android acceptance are still required. No workflow activation or production changes.

### Current-main reconciliation — owner continuation 2026-12-24

Reconciled the existing #971 draft against protected production baseline `f6450998503097e86344c5b3324bca81cbc65f1c`, preserving every current-main file outside the explicit reviewed candidate delta. The three previously reviewed runtime optimizations apply at unique exact source contexts (read initial section bounds once; reuse selected rail geometry; batch asynchronous exact-printing Decklist failed-art fallbacks). No new runtime algorithm, visual, CSS, account, navigation or data changes. Current main's #981 security/review classifier, full regression-retention assertions, card-density raster controls, and deterministic offline metadata fixture replace the obsolete draft versions byte-for-byte. The additive digital viewer timing sample retains the latest native callout and same-bitmap return assertions. Removed the old temporary Apple diagnostic job by restoring the exact current main workflow; no new activation, schedule, GPU spend or changed gate. Wired the existing exact-artwork browser comparison into the existing mobile suite before strict timing in both engines. Existing thresholds, strict headless and headed WebKit measurements, all old fixtures, and scope boundaries are unchanged.

Recomputed the compact shell version/digest and the three changed integrity entries against byte-verified published app/index; all 167 other pins remain byte-identical to current main. Local exact candidate: 62 focused unit/contract checks passed, zero failures; JS app and worker and changed browser fixture syntax valid. This is not full hosted or physical acceptance; actual combined browser regression suite and unchanged strict frame gate remain mandatory. Do not release this draft while strict acceptance remains red/unmeasured. GPU-backed proof unavailable on existing personal account; do not repeat CPU-only attribution or create new paid infrastructure. #980 still held and independent feature PRs proceed through their existing gates.


### No-cost Linux software worker comparison — 2026-12-25

The owner requested a free path, with no performance threshold reductions. On production-verified `93f9dedb7166a66a1b39c66deff0463aaff4929b`, [one-shot existing standard GitHub runner comparison 51863318310](https://github.com/evercrafting/evercraft-prototype/actions/runs/51863318310) compared Mesa default vs two software raster workers in both ports (ABBA, same host per port, forced software in both arms). The prior logs showed substantially more WPE CPU pressure than GTK; local native context/readback confirmed named llvmpipe threads 4/2/2/4 and identical pixel readback. All 24 frozen route observations on the actual hosted ports passed original geometry, movement, calibration and exact RGBA parity; process observations confirmed 4 vs 2 named renderer workers in both ports. Pressure declined, but unchanged strict live checks remained **GTK 3/7 under both configurations, WPE 1/7 under both**. Default/capped worst strict WPE 112/80 ms; default/capped GTK 43/43 ms. WPE frozen New Releases varied substantially (default 229, 74 ms maxima; capped 83, 86 ms), while capped Decks and p95 New Releases worsened. No repeat of this failed optimization, no permanent LP_NUM_THREADS setting, no substitution for either existing port, no waiver, no spending. The one-shot diagnostic trigger is removed by restoring the exact current-main workflow; retained test code is opt-in and diagnostic-only. Existing standalone additive mobile regressions and all protected release checks remain intact.

The three independently demonstrated controller/fallback improvements have been reconciled onto current production main at all nine exact source contexts, with the latest card chrome, library layout, discovery, branding, account, styles and append-only regression lane preserved. Regenerated only the compact app/index/worker pins from exact combined bytes; all other integrity entries and latest stylesheet unchanged. Local exact combined candidate: 38 focused unit/contract tests, including the new main card chrome and append-only lane, passed; changed browser scripts and worker syntax passed. Keep this draft held until unchanged cross-engine acceptance passes. GPU-backed Linux and physical iPhone/Android high-refresh validation still require access to actual appropriate hardware; no paid service or repeated blind software-run loop. 

### Short-reversal and viewport-isolation diagnostic — 2026-12-27

The existing deep-scroll draft is reconciled to main at `9af29546ce81a767006f24a1c00371f1ce5856cb`, including the protected button animation and current mobile registry. The previously validated controller/fallback optimizations are retained; no experimental containment or image-fetch behavior is enabled in runtime CSS or JS. The opt-in renderer test now evaluates layout/style containment, sized art viewport isolation, and scrollport containment separately on Decks, Card Directory, New Releases and Decklist. Use the existing pinned Playwright installation and fixture:

```sh
EC_RENDER_ATTRIBUTION_PHASE=viewport-isolation EC_RENDER_ATTRIBUTION_ENGINE=webkit EC_QA_HEADED=0 node tests/webkit-render-attribution.browser.cjs
EC_RENDER_ATTRIBUTION_PHASE=viewport-isolation EC_RENDER_ATTRIBUTION_ENGINE=webkit EC_QA_HEADED=1 node tests/webkit-render-attribution.browser.cjs
EC_RENDER_ATTRIBUTION_PHASE=viewport-isolation EC_RENDER_ATTRIBUTION_ENGINE=chromium EC_QA_HEADED=0 node tests/webkit-render-attribution.browser.cjs
```

For candidate eligibility: verify the property is active, exact tile geometry and exact RGBA at starting, intermediate, long-scroll and restored offsets; compare three valid native-control rows and two repeated candidate rows for each pattern, with a 10% minimum p95 interval improvement and no worst-gap regression. The short gesture includes native direction reversals, and any missing calibration or movement invalidates eligibility. At most one eligible variant gets a live ABBA replay; no automated runtime promotion. The separately logged nested-scroll lookahead probe distinguishes implicit root margin from an explicit scrolling root and feature-detected native scroll margin. It does not enable additional production fetches. These are diagnostic experiments, not substitutes for the unchanged cross-engine gates or actual physical iOS/Android high-refresh testing. Draft remains held pending measurements; no new release workflow, paid runner or loosened thresholds.

#### First native viewport experiment (2026-12-27)

Exact test checkout `89e0e57912937b939b622a42ef2233f583ca6bdd`, existing standard mobile run [52147799932](https://github.com/evercrafting/evercraft-prototype/actions/runs/52147799932). Chromium headless and WebKit virtual-display both calibrated idle, long native wheel and short five-reversal native controls. All four live/frozen routes measured; **zero containment variants eligible** in either engine. The scrollport-only CSS matched pixels but did not qualify for repeatable p95 improvement. Tile or artwork containment caused pixel differences on multiple routes (and Chromium New Releases tile containment changed geometry); do not ship these CSS overrides or assume DeckCheck's fixed-height row model fits this app. Headed WebKit live p95/max ms Decks 23/24, Cards 17/18, New Releases 26/26, Decklist 31/32; frozen Decklist 17/17. Chromium live Decklist 33.4/50 with frozen 16.7/16.8. Live Decklist remains a specific controller/asset-work investigation, not explained solely by frozen rendering cost. Headless WebKit controls calibrated, but first live wheel did not move the pane; no app timing verdict. Primed local Home and exact route with the existing fixture navigation helper and added hit/geometry/route diagnostics; missing movement remains failed, not a green result. Other routes may still report even when one fails.

All three browser profiles independently confirmed native implicit root with 150% root margin cannot prefetch past the nested scroll clipping boundary (target y=400, scrollport bottom=300, implicit false, explicit root true, native scrollMargin true). This establishes the actual lookahead defect, not a measured causal link to every frame stall. The new test-only bounded controller is feature-detected, leaves original visible/eager/high-priority behavior and src/srcset intact, never queues a distinct full-size artwork, limits to six pending and six optional warmed URLs per isolated lifecycle, drains only one low-priority item per valid idle opportunity, skips paused/hidden/detached/decoded/unresolved-responsive art, and disposes all work. The native A/B uses exact app artwork pool and viewport observer code with deterministic loopback synthetic card images, fresh contexts, paired long and short native movement, actual first-visible readiness, exact source identity, urgent/total request counts and frame intervals. Run with `EC_RENDER_ATTRIBUTION_ENGINE=webkit EC_QA_HEADED=0 node tests/artwork-lookahead-native.browser.cjs` (also headed and Chromium). Candidate eligibility is not deployment; require gain in both repeats and both patterns and no pacing/urgent/geometry penalty, then verify actual app routes before enabling. Existing strict gates and protected workflow unchanged, no physical refresh claim.

#### Terminal native lookahead and headless viewport follow-up (2026-12-27)

[52148910029](https://github.com/evercrafting/evercraft-prototype/actions/runs/52148910029), exact diagnostic source `90a819c0417aeb3947668fac6cad2933cc0be82e`. All three isolated native-art experiments completed and returned eligibility=false. Chromium candidate was active, reached its six-warm cap in some samples, but first-visible readiness was not better (long original 40%/0% versus candidate 0%/0%, short 50% for every arm). Same request counts (34 long, 28 short); no clear benefit. Chromium fixture used the emulated mobile profile without an explicit mobile viewport meta tag, so that result is an isolated same-fixture comparison, not physical/narrow-layout device proof. Both installed WebKit runner ports expose native scrollMargin but not requestIdleCallback; the candidate correctly disabled itself, so do not treat their identical baseline/candidate arms as A/B evidence. GTK original short readiness 100%, long 60%. WPE original short readiness 100%, long 40%/60%, with one 398ms first-run gap and otherwise unsustained difference. Keep the existing native visible loading, do not ship speculative warm changes, do not repeat this unsupported prototype unchanged.

Corrected WPE viewport follow-up calibrated both controls and measured native Card Directory and Decklist; Decks and New Releases wheel hit an icon button and input respectively and did not move, so those are failed input samples, not frame-rate evidence. Card Directory live p95/max 259/259ms (frozen original long 588/588, 43/43, 39/41); Decklist live 52/147ms (frozen original 42/43, 32/35, 34/37). Again no containment candidate eligible for both patterns with exact parity. Main route hit-testing logs identify invalid interactive targets separately; do not retry the unchanged software host or relax the strict suite. Real hardware GPU/physical 60/120Hz remains an unresolved measurement gap. The warmed Decklist live/frozen gap in both other engines supports focused application-path investigation without attributing all motion problems to a single JavaScript or CSS cause. Existing app runtime and protected workflow byte-identical to previous draft except for the already reviewed three runtime controller/fallback improvements; temporary diagnostic jobs removed. No deployment, no 120Hz claim.

### Combined observer lifecycle release and deeper Decklist candidate — 2026-12-27

Reconciled the three existing scoped runtime optimizations onto the exact protected #1068 merged revision `14b62da00506afdc738c067d80ad64ae15bb6f79` (tested head `50a1abc2ed59d98672cc9e8d252b3c9b8194250e`). The #1068 exact gate [52165318415](https://github.com/evercrafting/evercraft-prototype/actions/runs/52165318415) completed all six mobile browser shards and both mobile aggregate checks. Its observer retirement, bounded per-rail resize work and independent permanent browser regressions are retained. The three existing deep-scroll changes apply cleanly at all eight app patch hunks, no stylesheet/layout/material, data, account, navigation or cache policy change. The combined app, worker and index changed pins match the verified local bytes; the other 177 existing integrity entries are unchanged. All 34 focused tests pass (including both observer suites, exact fallback retirement, section work, and retained strict lane checks); JS/worker syntax pass. The hosted exact combined strict seven-route gate has not passed: retain this draft, previous failing results, and the independent physical-device validation requirement. No new provider, no gate relaxation and no experimental CSS or prewarming admitted.
