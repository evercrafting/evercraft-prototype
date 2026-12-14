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

Use the existing press, surface-feedback, sheet/menu and viewer-fade CSS paths through `--ec-motion-*`. They keep original durations where preserving the correct cancellation, focus or overlay layering is important. Web Animations use the matching named interaction families in `uiMotion` rather than querying CSS from a live pointer/viewport event. Preserve explicitly tuned gesture and shared-art paths, including the EverCraft Score ring, without adopting generic standby durations.

Home and Library primary captions are readable immediately, even while the Home greeting’s two-beat 380 ms entrance or the Library possessive appears. Directory/Tools can use a 280 ms fade from high opacity on genuine page entry, without translated title boxes, waiting or replays on filters, search, or closing an overlay. The New Releases title stays solid and WHAT’S NEXT keeps the approved 340 ms fade-up. Library secondary entry uses 370 ms. Honor the OS reduced-motion preference, including cancelling an in-flight text reveal when that preference changes.

Release acceptance: exact 3:2 and title measurements on 320/390/430 virtual Chromium and WebKit; long Library name with enlarged text; true first and repeated navigation; visual viewport while typing; real card overlay transitions and return; primary title no-delay/no-replay and reduced motion. Record timings as local diagnostics, not physical mobile-device benchmarks. Keep shell and worker versions synchronized, preserve saved data in a same-profile upgrade and rollback, and verify Pages separately.
