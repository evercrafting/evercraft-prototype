# EverCraft typography and motion standard

Use the existing Inter face and exact EverCraft brand assets without redrawing or reweighting the EverCraft wordmark. Keep the full five approved 3:2 images; typography never substitutes for or transforms the artwork. The shared hero caption uses a 16 px inset, the same lower-left baseline and a localized gradient for contrast.

| Role | Normal mobile presentation |
| --- | --- |
| Page title | 30–32 px, weight 680, modest negative tracking |
| Library possessive | 15–16 px, medium, wraps without truncating |
| Greeting and WHAT’S NEXT | 12–13 px, semibold, readable tracking |
| Main section title | 21–23 px, weight 650 on the primary surfaces |
| Tools label / description | 16–17 px at 650 / 13–14 px regular |

Use the `--ec-type-*` role from styles.css rather than unrelated local font sizes. Keep native controls and card information at their established competitive sizes; do not apply a headline token to cards, exact printing metadata, prices, deck navigation or analysis numbers. The art remains its primary region and a long personalized name wraps at enlarged text settings.

Use the existing press, surface-feedback, sheet/menu and viewer-fade CSS paths through the shared motion tokens. These ranges describe the intended feel, not absolute limits for finger-driven motion. Use the existing family before inventing a new one.

| Interaction | Intended feel | Existing implementation |
| --- | --- | --- |
| Press and immediate acknowledgment | 80–120 ms | 80 ms press; typing/interaction never waits for animation |
| Small state or filter feedback | 120–180 ms | 150 ms state feedback; no title replay |
| Menus and short sheets | 180–240 ms | Existing 180, 220, or 240 ms tokens where used |
| Ordinary overlay dismissal | 180–240 ms | Existing quick-exit family; preserve the longer, interactive Notifications release/spring when needed |
| Card viewer opening | 220–280 ms | Intended settled experience; keep the tested shared artwork, cancellation and existing viewer-specific thresholds |
| Explore and contextual transitions | 220–300 ms | 260 ms shared Explore token and reversible center geometry; 280 ms contextual Tools caption only |
| Primary destination title entrance | ~300 ms | 300 ms from 90% opacity, 5 px rise, no delay |
| Approved supporting captions | Preserve each cue | New Releases WHAT’S NEXT 340 ms, Library possessive 370 ms, original Home greeting and username 1500 ms |

The five primary headings share one 300 ms, 5 px rise from 90% opacity on genuine destination entry. The route owner evaluates it after scroll restoration, keyed by normalized primary route: Cards and Commanders are one destination; New Releases categories/See All are one destination. It does not replay on search, filters, updates, restored reading positions, opening or closing Explore, returning from a card or other overlay, or ordinary scrolling. The original Home greeting and username use the exact 1500 ms curve from #450/#453; readiness replaces its old startup timer. Supporting cues never hide or delay the primary heading. Newly mounted animated elements hold their own exact first pose before the readiness gate, then hand off to animation in the same task. This prevents already-painted text from fading backwards. Keep exact fonts, text hierarchy, layout and safe insets.

### When the primary entrance may start

Mount and enable the existing navigation and screen immediately from current local state. The authentication/recovery status is out of flow; it still uses the existing auth policy and recovery action. No widget, optional feed, remote avatar, or optional remote deck artwork can gate Home. The local font and current responsive hero are prepared before the entrance. Use the existing reserved cover region; only an actually visible, same-origin Last Opened cover joins the preparation. Empty or failed cover slots retain the same geometry with current deck facts. When the current hero fails, keep the static caption instead of animating over missing artwork.

Wait for a foreground document, the closed launch status, a visible route caption and painted shell/dock frames. Do not guess an operating-system duration. A cold document waits until it is visible; backgrounding an already-entered document settles the motion without replay. A genuine navigation may request another entrance. Input, route departure or reduced motion cancels pending decoration. Do not hide usable content, add a startup timer or delay navigation so that an animation completes. Use only the active route artwork and the actual Last Opened cover as eager art on a cold Home entry; the existing opportunistic next-route and deck-art warming remains bounded, subordinate and Save-Data aware. Never pin user material into the versioned immutable app-shell cache.

Use matched named Web Animation families for code-owned interactions instead of reading CSS in a live gesture. A swipe, pinch, reverse or interrupted gesture should follow the finger and commit or settle without stale callbacks. Preserve proven card-viewer/notification physics and shared-art ownership rather than rewriting them to fit the timing table. Preserve the visually distinct EverCraft Score ring and its existing timing. Honor reduced motion, including canceling an in-flight reveal when the OS preference changes. A future binder can reuse this standard once implemented and authorized; no binder UI or state ships from this document.

Release acceptance: exact 3:2 and title measurements on 320/390/430 virtual Chromium and WebKit; long Library name with enlarged text; true first and repeated navigation; visual viewport while typing; real card overlay transitions and return; primary title no-delay/no-replay and reduced motion. Record timings as local diagnostics, not physical mobile-device benchmarks. Keep shell and worker versions synchronized, preserve saved data in a same-profile upgrade and rollback, and verify Pages separately.

## Permanent premium motion acceptance — every existing and future surface

Owner direction (Dec 22, 2026): interaction quality is an app-wide requirement, not a new visual theme. Use the supplied expand/return recording as a motion-quality reference: the visible object connects continuously to its destination and back, immediate feedback, coherent settling, no duplicate image or blank intervening frame. Reuse EverCraft's original controls and shared motion, not another application's proprietary UI. Preserve previously approved durations, artwork, materials, layout, and behavior unless a measured defect justifies a narrowly reviewed correction.

- Target responsive 60 Hz on supported phones (a frame interval of about 16.7 ms). Treat that as a performance target, not an assertion based on emulated viewport dimensions or a 30 fps recording. Measure real foreground interaction frame intervals and long stalls on iPhone and Android in the installed app. Record device/OS, build, route, cold/warm state, sample size, median and p95 frame interval, dropped/long frames and visual observations. Investigate visible misses; never claim physical 60 FPS from headless browser timing.
- Prefer transform/opacity on isolated moving foreground layers; do not animate the glass filter, shadow, or a whole page by default. A deliberate expanding section may animate its own layout when necessary to move following content coherently; profile the actual list and avoid global reflow. No perpetual animation-frame polling or repeated layout reads while idle. Bound artwork preparation, cancel on departure, and leave usable UI responsive during loading.
- Keep a single owner for every transition, overlay, gesture and artwork. Reverse from the current presentation during interruption, fence stale completion callbacks and remove temporary layers. Keep the exact printing opaque throughout movement and decoded handoff. Missing/failed imagery must still open and close normally.
- Navigation and selection must respond immediately, without waiting for secondary artwork, network, or a decorative transition. Preserve all route history, scroll position, search/filter state, selection, focus, keyboard/safe-area behavior and saved/draft/account state; never use movement as a reason to remount an unrelated screen.
- Exercise rapid consecutive/reverse actions, drag/cancel, back, keyboard, route changes mid-flight, short/long content, narrow phones, cold/warm reload, image failure and system reduced motion (including switching it mid-flight). Ensure no white flashes, double artwork, clipping, stray overlays, screen jump, dropped action, or hanging input. Motion should settle and stop its work after completion.

### Audit and regression coverage

Use this inventory to review actual existing interactions and to select applicable existing suites for future features. It is not a second design system or new release gate. Run existing normal protected release and retention checks; add a scoped regression for each confirmed defect, preserving all previously accepted tests. Do not claim a route passes solely because it shares a CSS token.

| Surface | Existing behavioral evidence to exercise / extend |
| --- | --- |
| Primary + deck dock, Explorer, tabs and filters | `dock-sliding-highlight`, `unified-segmented-tabs`, `segmented-motion-idle`, `explore-title-motion`, `text-motion`, `release-tabs-focus`; stable page/indicator geometry and real navigation |
| Decklist expand/collapse, card menus, details | `decklist-section-motion`, `decklist-options-motion`, `decklist-card-menu`, `decklist-graphite-viewer`; repeated actions and preserved list state |
| Card details, fullscreen zoom, gestures and printings | `decklist-shared-transition`, `viewer-shared-transition`, `card-viewer-dismissal`, `viewer-layer-authority`, `card-viewer-layout-alignment`, `release-viewer-continuation`; one opaque exact card and correct return target |
| Sheets, drawer, notifications, settings, scanner, quick-add | `overlay-header-system`, `overlay-scroll-owner`, `popup-identity`, `popup-quick-add` plus route-specific browser tests; one scroll/overlay owner, immediate dismissal |
| Home, Library, Discover, releases, Forge, Analysis/Upgrades, Collections and Social | Existing route-specific tests on each available feature, not a substitute for authentic capability QA; exercise entry, selection, content changes, exits, reopen and preserved focus/scroll. |
| Installed upgrade | `installed-auto-adoption` and installed live adoption on both origins, preserve shell pins and saved/draft/account continuity |

Keep this standard authoritative alongside the existing release and shared-shell rules. Coordinate shared paths with active workers, make surgical changes on an owned branch, reconcile current main, and verify exact combined bytes. No blanket timing reset, full-screen transition, color change, auth/data change, additional release workflow or AI monitoring schedule is authorized by this standard.


### Repeatable 60 Hz motion benchmark

Use the repository-owned `tests/premium-motion.browser.cjs` for existing shared interactive routes and `tests/premium-motion-focused.browser.cjs` for repeated fresh Library sessions and New Releases transitions. They exercise real mobile-profile taps against a loopback fixture, synthetic saved decks and public artwork only; they do not sign in, write production data or require a new scheduled job. Run for each changed route and expand the inventory when introducing a new interaction; keep route-specific visual, interruption, reduced-motion, accessibility and state tests as well.

With the existing Playwright QA installation, from the exact candidate checkout:

```sh
EVERCRAFT_QA_ENGINE=chromium EC_MOTION_WIDTH=390 EC_MOTION_REPEAT=3 node tests/premium-motion.browser.cjs
EVERCRAFT_QA_ENGINE=chromium node tests/premium-motion-focused.browser.cjs
EVERCRAFT_QA_ENGINE=webkit EC_QA_HEADED=1 xvfb-run -a node tests/premium-motion.browser.cjs
EVERCRAFT_QA_ENGINE=webkit EC_QA_HEADED=1 xvfb-run -a node tests/premium-motion-focused.browser.cjs
````

On Linux use the normal pinned Playwright/browser install already used by the mobile QA suites (`EVERCRAFT_PLAYWRIGHT` may point at that package). The headed WebKit/Xvfb route avoids treating an under-sampled headless clock as a device measurement. Repeat widths 320 and 430 with the applicable real route suite. The blank control must be foreground and comparable to 60 Hz; report under-sampling rather than filling in missing frames. Use `EC_MOTION_STRICT=1` for a targeted acceptance run: valid samples, p95 frame interval at most 20 ms, no frame gap over 50 ms, first visible response at most 50 ms, and no action/state failure. Report-only mode prints every flag for diagnosis; it is not a pass if target flags remain. Optional Chromium CPU profiling is diagnostic, never acceptance timing. No global duration change or new release gate substitutes for correcting a measured defect.

**Scroll-work and attribution guard.** Background cover-price refreshes must not calculate or request quote summaries while native scroll is active; resume the latest visible values at settle, including after a same-screen rebind. The protected `tests/deck-cover-scroll-work.test.cjs` executes the actual controller and guards this invariant. On flagged WebKit scroll routes, `tests/interaction-scroll-pacing.browser.cjs` logs the original cold sample, the settled sample, two reversible test-only paint isolates (backdrop and image painting), and the restored material sample at the same geometry. Record the artwork-pending state and actual movement with each sample. These isolates are diagnostic evidence, not permission to remove approved glass or art in production; they cannot establish physical FPS, image decode cost, or causality by themselves. Compare normal and restored samples; do not treat an undersampled clock as a pass.

**Physical-device acceptance remains separate.** On the installed app, connect iPhone Safari Web Inspector or Android Chrome's remote Performance inspector; record the exact phone/OS/build, 60 Hz or higher display mode, route, cold/warm state, and repeat real taps, drag/reversal, open/close and scroll. Inspect main-thread/rendering activity and actual frame pacing; record median, p95, long stalls, tap response and visual artifacts with no private deck/account data. A routine screen recording or a virtual rAF trace cannot establish physical scanout FPS. Keep hardware-specific exceptions explicit.

### Non-card interactive sheet standard (Dec 23, 2026)

For the installed Home Screen shell, opt new **non-card** pull-dismiss sheets into the reviewed `le(..., {nonCardMotion:true})` contract (e.g. Notifications, own profile/status/media, Settings confirmations, Share EverCraft and installation help). Use the existing grip and close semantics, and retain the original close callback, focus, route, safe area and scroll ownership. Do not use this opt-in from card detail/viewer/zoom, printing, decklist, deck editor, deck creation/import/scanner, card-bearing overlays or other protected card interactions. Those keep their existing `ec()` path and independently tested motion. Native browser dialogs and Social's independently owned dialogs retain their existing boundaries; apply this acceptance prospectively to new app-owned non-card pulls, not a blanket rewrite.

- Respond to the first claimed directional move immediately, then coalesce subsequent input to one frame callback. Track the actual finger without transition lag; sample the presented transform once when regrabbing an entrance or return. Use release displacement and recent velocity rather than an earlier average, honor reversal/cancel and multitouch, preserve horizontal row gestures and native scrolling.
- Animate transform and scrim opacity. Full-height non-card sheets progressively reveal their fixed 24 CSS px top contour from flush at rest across the first 110 px of pull, reverse from the presented contour on regrab, and settle shape and translation together. Translate an inert fixed-radius paint plane inside the existing rectangular sheet, not animated border radius, a dynamic clip mask, changing safe-area inset, separate header motion or live blur. Compact overlays retain their existing fixed corners. The approved stationary glass/tint and typography are unchanged; the moving panel uses EverCraft's graphite tint. Clear temporary motion state after settling; do not leave any idle frame loop or competing input owner.
- Keep the 60 Hz target and the existing device acceptance requirements above. Run `node --test tests/non-card-sheet-pull.test.cjs` and `node tests/non-card-sheet-pull.browser.cjs` (Chromium / WebKit) for isolated controller and production CSS checks, plus the actual notification, profile, settings, sheet-swipe, deck-sheet-parity and shared exit/retention suites. Inspect 320/390/430 widths with cold/warm and rapid reversal, top scroll, safe areas, focus restoration, real dismissal callbacks, reduced motion and actual saved/draft behavior. The isolated frame probe uses synthetic events and a fixture, not physical display FPS. Never mark a live release or physical 60 FPS as verified without evidence.

### Golden rule — touch, tap, drag and native scroll (Dec 23, 2026)

Every EverCraft interaction, present and future, must acknowledge input immediately, keep movement attached to the finger and yield to native scrolling at the display/browser's supported refresh cadence. This extends the existing motion acceptance, not the visual design, approved animation durations, or release workflow. Do not cap a 90/120 Hz-capable gesture to 60 Hz or an artificial timer: use the actual animation frame clock and native scroll physics. OS/browser power, accessibility, thermal and refresh policies remain authoritative; no software promise of 120 Hz or zero dropped frames on all hardware.

| Acceptance on a calibrated foreground device | Budget / behavior |
| --- | --- |
| Input receipt to visible feedback | Aim for next available frame; p95 <= 50 ms for taps, clicks, opening, closing, selection, and starts of asynchronous actions. Pending feedback is not a successful write. |
| Display opportunity | 60 Hz: 16.67 ms; 90 Hz: 11.11 ms; 120 Hz: 8.33 ms. Where browser/device supports it, target actual native cadence, including scroll and drag. |
| Foreground frame pacing | Median near the measured control cadence, p95 <= 1.25 times its frame interval; investigate every >2-frame miss and every >50 ms stall. |
| Direct manipulation | First claimed move immediately; at most one paint per animation frame, latest position wins, no transition lag while held, reversible/cancel-safe release from presented position. |
| Native scroll | No JS-driven ordinary scroll, global non-passive touch/wheel interceptor, repeated layout polling or new scroll owner. Scope cancellation to a recognized gesture and its lifecycle. |
| Integrity/accessibility | No blank frame, white artifact, duplicate artwork, wrong hit target, lost action, lost scroll/focus/draft, or change to keyboard, zoom, reduced motion or native back. |

Maintain a route-by-interaction matrix in the owning PR (Home/Library, Directory/Commander Discovery, Discover/New Releases, Forge, deck Overview/List/Analysis/Upgrades/Playtest, menus/popups, Notification/Settings/profile sheets, card/printing/zoom, search/filters, Collections and permitted Social/device surfaces). Mark unexercised, short/no-scroll, permission-gated and unsupported cases explicitly. Run existing behavior and source/unit tests, the existing cross-engine mobile checks and targeted browser diagnostics at 320/390/430 widths, cold and warm, rapid repeated/reversed actions and scroll, keyboard, offline/reconnect, image failure and reduced motion. Never convert a missed budget into a pass by changing thresholds, disabling functionality, shrinking fixtures or claiming a virtual clock is a physical display.

`tests/interaction-scroll-fast-path.test.cjs` protects contact-scoped edge back, no document-wide scroll interception, and observer-driven progressive browsing; the existing release unit suite runner discovers it automatically. `tests/interaction-scroll-pacing.browser.cjs` adds actual browser wheel scrolling in guest routes and exact edge-contact ownership checks. Run it with the existing Playwright setup in Chromium and WebKit (the latter headed when measuring timing), optionally `EC_MOTION_WIDTH=320|390|430` and `EC_MOTION_STRICT=1` on a calibrated foreground runner. The existing mobile job runs the behavioral scroll and gesture probe (timing report-only on shared CI); Chromium also exercises device-protocol touch. WebKit wheel uses a narrow desktop engine profile because its mobile automation backend lacks trusted wheel input; the iPhone profile separately exercises edge-contact ownership. The wheel and device-protocol input probes are not physical finger gestures; actual iPhone/Android touch traces, including rapid drags, fling and reverse, remain necessary. A rAF timestamp and DOM-state acknowledgment are scheduling/state proxies, not proof of visible first paint. Use browser performance input/paint traces or high-speed physical recording for that metric; record input delay and action commit separately from animation settlement, and do not include private deck or account information.

Future work must reuse existing shared primitives, avoid per-feature timers and scroll interceptors, add regression coverage for new interactions, and use established protected release verification. No new recurring AI monitor, paid service, additional workflow or weakened gate.
