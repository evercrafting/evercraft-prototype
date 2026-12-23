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

**Physical-device acceptance remains separate.** On the installed app, connect iPhone Safari Web Inspector or Android Chrome's remote Performance inspector; record the exact phone/OS/build, 60 Hz or higher display mode, route, cold/warm state, and repeat real taps, drag/reversal, open/close and scroll. Inspect main-thread/rendering activity and actual frame pacing; record median, p95, long stalls, tap response and visual artifacts with no private deck/account data. A routine screen recording or a virtual rAF trace cannot establish physical scanout FPS. Keep hardware-specific exceptions explicit.

### Non-card interactive sheet standard (Dec 23, 2026)

For the installed Home Screen shell, opt new **non-card** pull-dismiss sheets into the reviewed `le(..., {nonCardMotion:true})` contract (e.g. Notifications, own profile/status/media, Settings confirmations, Share EverCraft and installation help). Use the existing grip and close semantics, and retain the original close callback, focus, route, safe area and scroll ownership. Do not use this opt-in from card detail/viewer/zoom, printing, decklist, deck editor, deck creation/import/scanner, card-bearing overlays or other protected card interactions. Those keep their existing `ec()` path and independently tested motion. Native browser dialogs and Social's independently owned dialogs retain their existing boundaries; apply this acceptance prospectively to new app-owned non-card pulls, not a blanket rewrite.

- Respond to the first claimed directional move immediately, then coalesce subsequent input to one frame callback. Track the actual finger without transition lag; sample the presented transform once when regrabbing an entrance or return. Use release displacement and recent velocity rather than an earlier average, honor reversal/cancel and multitouch, preserve horizontal row gestures and native scrolling.
- Animate transform and scrim opacity. Full-height non-card sheets progressively reveal their fixed 24 CSS px top contour from flush at rest across the first 110 px of pull, reverse from the presented contour on regrab, and settle shape and translation together. Translate an inert fixed-radius paint plane inside the existing rectangular sheet, not animated border radius, a dynamic clip mask, changing safe-area inset, separate header motion or live blur. Compact overlays retain their existing fixed corners. The approved stationary glass/tint and typography are unchanged; the moving panel uses EverCraft's graphite tint. Clear temporary motion state after settling; do not leave any idle frame loop or competing input owner.
- Keep the 60 Hz target and the existing device acceptance requirements above. Run `node --test tests/non-card-sheet-pull.test.cjs` and `node tests/non-card-sheet-pull.browser.cjs` (Chromium / WebKit) for isolated controller and production CSS checks, plus the actual notification, profile, settings, sheet-swipe, deck-sheet-parity and shared exit/retention suites. Inspect 320/390/430 widths with cold/warm and rapid reversal, top scroll, safe areas, focus restoration, real dismissal callbacks, reduced motion and actual saved/draft behavior. The isolated frame probe uses synthetic events and a fixture, not physical display FPS. Never mark a live release or physical 60 FPS as verified without evidence.
