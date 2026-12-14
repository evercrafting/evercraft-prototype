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
