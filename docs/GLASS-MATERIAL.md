# EverCraft gray glass material — owner-approved restoration

The neutral graphite glass is a shared material, not a second opaque page background. Keep the existing route, gesture, focus, artwork and control owners. The separately coordinated popup identity consumes this same neutral RGB and sheen; its menu geometry, control shape, and animation are not defined by the material.

## Contract

- Shared neutral graphite RGB `43,44,47`, original translucent base budget `.70`, denser readable budget `.78`, common sheen, and background-only diffusion. Ordinary sheet budget is `.74`; card details use `.68`. Compact independently owned popups may use their reviewed `.83` budget. Do not raise opacity to 1 or layer an opaque gradient under the material to hide flicker.
- Notifications and other full-screen sheets using that presentation use a bounded `.50` dimmer and `.74` material rather than the old `.95` plus `.82` combination. Underlying color should be measurably visible, not readable high-contrast detail. Keep title/grip, avatars and controls independent, fully opaque and sharp.
- The global and contextual dock, drawer, card viewers, printing and Profile media sheets, Deck options/export, Analysis and Upgrades sheets, Discovery selector, Explore, reminder pane, scanner result and floating notices share the neutral palette. Scrolling primary navigation uses the same material; resting headers, ordinary browse/reading screens, the immersive full-card image matte, camera, auth surfaces and ordinary controls do not become glass merely because they are dark.
- Keep live backdrop sampling paused only in the existing active pull, nested/covered overlay, or Decklist shared-element flight. Restore the settled glass independently of full-resolution artwork decoding. Never dim the actual card bitmap, reintroduce crossfading artwork, animate a full-screen filter, or weaken the 240/210 ms flight. Reduced transparency and unsupported engines retain legible solid fallback; reduced motion remains independent.
- Any new overlay role must extend an existing shared material owner and its regression coverage rather than introducing an opaque background to work around performance. The popup/field work lanes retain their own approved control geometry; authentication, account behavior, navigation, and data remain unchanged.

## Regression evidence

- `node --test tests/shared-glass-material.test.cjs tests/decklist-shared-transition.test.cjs` guards palette, effective opacity budgets, original motion and fallback.
- `EVERCRAFT_QA_ENGINE=chromium node tests/shared-glass-material.browser.cjs` and the WebKit equivalent exercise actual stylesheet material and warm/cool raster response at 320, 390 and 430 CSS px. This uses disposable markup and no account data.
- The existing real-route Notifications, upper-navigation crystal, shared-card-panel and card-viewer-dismissal browser suites assert translucency, readable sharp foreground, exact printing, delayed-decode bitmap continuity and interrupted gestures. Do not substitute the isolated fixture for these real-route checks. WPE backdrop diffusion differs from physical iOS; physical device acceptance remains separate.
- Run the ordinary protected release gate and verify matching production shell/worker bytes on both normal origins.
