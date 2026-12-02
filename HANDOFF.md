# EverCraft handoff

Updated December 2, 2026. Work on `evercrafting/evercraft-prototype`, branch `main`. Preview: https://evercrafting.github.io/evercraft-prototype/#/home. The separate application repository has its own release path.

## Current build

- Includes the refreshed Overview, Decklist, Cards, Upgrades and Analysis. Navigation uses smoked glass. Decks and Decklist searches expand on demand and reset on scrolling or navigation.
- A manual run unlocks score, assessed bracket, card roles and suggested swaps for the current saved list. The dial reveals the score over five seconds before the completion notice. Confirmed on the live Chrome preview. Overview displays land and MDFC counts separately, and the engine counts land-faced MDFCs while excluding transform backs.
- Both profile GIPHY pickers were verified with live search, selection, and persistence after reload. The prototype still uses simulated sign-in and browser-local storage.
- The exact-printing change passes the release feed’s set, collector number and finish into the printing picker. Confirm exact art, selection and purchase link in the live preview.

## Open work, in order

1. Mobile acceptance. Test Safari and installed PWA on an iPhone and Chrome on an Android phone. Cover greeting and library-text replay, glass top and bottom bars, safe areas and keyboard, search expand/reset, five-second analyze and completion timing, Reduce Motion and deck navigation.
2. Card art and gestures. Confirm first visible large image is sharp in Cards, Decklist, Upgrades, and New in Magic. Measure cold and warm open, swipe, flip, zoom, and deliberate swipe-down dismissal. Check rapid taps, offline/reload cache, long scrolling, blank recently listed printings, and exact-printing TCGplayer links. Verify precon and Secret Lair tiles across all tabs and app restarts.
3. Recommendations. Audit the top-five ranking on representative decks and keep fewer results when deserved. Build a separate ranked synergy browser with deck-specific reasons and concrete card interactions, including candidates beyond direct swaps. Exclude unsupported and infinite-combo suggestions by default. Validate suggested changes against Commander legality, assessed bracket, protected cards, and deck goals. Review budget, Focus, preview and apply flows.
4. Analysis quality. Validate score stability on printing-only and small list changes, explain why each assessed bracket applies, verify card-role classification and overlapping counts, and compare ramp, draw, interaction, protection, resilience, engines, sacrifice/tribal, and win conditions against representative decks. Keep analysis inside the selected deck, with no target bracket picker.
5. Deck workflow regression pass. Check import, Add Cards, printing changes, custom covers, pinned order, uniform tiles, commander color identity, section jumps, token detection, and saved state after closing the PWA.
6. Account milestone. Real Google sign-in, persistent sessions, safe migration of browser-local decks, backups and cross-device sync on web/iPhone/Android. Scope the production backend and data model before changing authentication or storage.
7. Later product work. Validate what Tools currently supports for rules questions and scanning. Define physical-card scanning, then friends and pods, broader device polish, and desktop follow-up after mobile. These are separate from the deck analysis action.

This is the recoverable backlog from the build and project history. Add newly recovered requests once their status has been checked against GitHub.
