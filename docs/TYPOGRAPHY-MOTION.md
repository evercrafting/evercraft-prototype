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
| Approved supporting captions | 340–380 ms | New Releases WHAT’S NEXT 340 ms, Library possessive 370 ms, Home greeting 380 ms |

All five primary headings are stationary, fully readable on first paint, and never play entrance motion or replay when filtering, searching, scrolling or returning from an overlay. Existing personalized/supporting caption beats remain separate from headings, and must not block reading or interaction. The existing Home and Library supporting cue can repeat only after a deliberate complete departure from its viewport, never during ordinary in-view scrolling. New Releases retains its approved eyebrow. Keep exact fonts, text hierarchy, layout and safe insets.

Use matched named Web Animation families for code-owned interactions instead of reading CSS in a live gesture. A swipe, pinch, reverse or interrupted gesture should follow the finger and commit or settle without stale callbacks. Preserve proven card-viewer/notification physics and shared-art ownership rather than rewriting them to fit the timing table. Preserve the visually distinct EverCraft Score ring and its existing timing. Honor reduced motion, including canceling an in-flight reveal when the OS preference changes. A future binder can reuse this standard once implemented and authorized; no binder UI or state ships from this document.

Release acceptance: exact 3:2 and title measurements on 320/390/430 virtual Chromium and WebKit; long Library name with enlarged text; true first and repeated navigation; visual viewport while typing; real card overlay transitions and return; primary title no-delay/no-replay and reduced motion. Record timings as local diagnostics, not physical mobile-device benchmarks. Keep shell and worker versions synchronized, preserve saved data in a same-profile upgrade and rollback, and verify Pages separately.
