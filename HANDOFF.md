# Evercraft handoff

Updated December 2, 2026.

## Current checkpoint

- Repository: `evercrafting/evercraft-prototype`, default branch `main`. Preview: https://evercrafting.github.io/evercraft-prototype/#/home.
- Home greeting replay shipped in [PR #25](https://github.com/evercrafting/evercraft-prototype/pull/25), merge `3cebdde`. Verified on the live preview in Chrome with `app.js?v=5.0.mobilepolish16d`. The greeting restarted after scrolling past the banner and back up. Repeat-return, partial-scroll, and reduced-motion logic also passed a scripted check. Physical iPhone Safari and Android Chrome remain unverified.
- New in Magic mist behavior shipped in PRs #23–24. Exact artwork for Secret Lair previews shipped in PR #21. Check the live behavior before reopening either area.
- Prototype sign-in is simulated and deck edits are stored in the current browser. Treat real account sync as a separate milestone.

- Welcome replay follow-up makes the greeting text itself the scroll boundary and handles returning from a restored scroll position. Scripted regression checks passed. Build `5.0.mobilepolish16e` still needs physical phone verification.

- Build `5.0.mobilepolish16f` preloads large card images around the viewport and uses large artwork for the first lightbox frame, neighboring cards, and the deck viewer carousel. Cold opens wait for decoding. Retest Penance Stare and printings on iPhone Safari and check swipe, flip, and close under slow networking.

- Build `5.0.mobilepolish16h` replaces GIF presets and GIF file uploads with GIPHY link import for avatar and banner. Still-image uploads and banner positioning remain available. In-app GIPHY search requires Evercraft GIPHY Web API keys.

- Build `5.0.mobilepolish16i` preloads the large rendition for visible cards (including feed thumbnails) and opens the viewer only when the image is ready. New in Magic warms preview thumbnails and both release artwork lists. The service worker retains supported artwork across reloads. Verify with an iPhone cold start, warm restart, long scroll, and all three tabs.

- Branch `codex/profile-giphy-picker` replaces GIPHY link import with an in-sheet trending and search grid. Both section keys returned live GIPHY search results. Verify both fields in the deployed preview, including saving and refreshing. Saved selections persist by GIF ID.

- Build `5.0.mobilepolish16k` adds the artwork-backed Decks library header and groups the existing New Deck, search, and sort controls above the deck tiles.

- Build `5.0.mobilepolish16l` uses Home’s greeting effect for the Decks library title and count on page entry and on scrolling back after the heading leaves view. Reduce Motion is respected.

- Build `5.0.mobilepolish16m` applies the greeting replay to the personalized library line only. The Decks title and count remain stationary.

- Build `5.0.mobilepolish16n` shares the exact Home greeting CSS with the personalized library line. Scroll replay rewinds the CSS animation through the browser animation API, with a class restart fallback.

- Build `5.0.mobilepolish16q` overlays standard app navigation on the scroll pane with translucent glass. On Decks, the masthead artwork extends behind it at the top of the page.

- Build `5.0.mobilepolish16r` adds the stag artwork behind Cards with the shared haze treatment and full-width search and discovery tabs.

- Build `5.0.mobilepolish16s` lets New Printings rows grow with metadata and uses card names as row titles.

- Build `5.0.mobilepolish16t` evenly fills the four-item main navigation capsule. The deck-specific navigation retains its commander thumbnail layout.

- Build `5.0.mobilepolish16u` adds an Analyze deck action to Overview and shows selected role pairings in Analysis. The existing engine scores the saved Commander list.

- Build `5.0.mobilepolish16v` applies a darker smoked-glass treatment to the left navigation drawer.

- Build `5.0.mobilepolish16w` applies the drawer’s smoked-glass styling to both bottom navigation layouts.

- Build `5.0.mobilepolish16x` starts warming saved swap artwork before opening Upgrades and prioritizes the first five swap rows when the tab renders.

- Build `5.0.mobilepolish16z` uses labeled Focus and Card budget selects, trims Upgrades header copy, and applies the budget to engine-backed cards.

- Build `5.0.mobilepolish17a` adds the moonstone spider artwork and haze to the Decklist header, including its search, Add Cards, and section shortcuts.

- Build `5.0.mobilepolish17c` refines the Decklist masthead with clearer artwork on the right, matched toolbar controls, and softer category shortcuts.

- Build `5.0.mobilepolish17e` refreshes Analysis and reveals the result over five seconds after a manual analysis. Reduced Motion displays the result immediately.

## Next up

1. Verify Home greeting replay on mobile. Scroll fully past the greeting and back twice, then leave Home and return. Check partial scroll and Reduce Motion. Use a phone-sized browser if hardware is unavailable and record the difference. Open a fix only for a reproduced issue.
2. Audit the mobile card overlay and printing changes. Check same-page enlargement, swipe and arrow navigation, image preload, text flicker, newly listed printing images, and the exact-printing TCGplayer link.
3. Audit New in Magic images for Commander precons and Secret Lair. Check the title reveal on banner return and while changing subtabs.
4. Check deck navigation and analysis. Keep analysis inside the selected deck and Tools for scan and questions. Verify pinned deck order, consistent tile size, commander color identity, and the effective land count breakdown including land-faced MDFCs.
5. Verify recommendation surfaces. Show the five best swaps overall and a separate ranked synergy list with deck-specific explanations. Honor the selected bracket and default to excluding infinite combos.

Items 2–5 are recovered requests that need comparison against the current build before implementation. This list covers the context available at handoff time. Add any recovered requests from earlier sessions after checking their status against GitHub.
